'use strict';
// Mode Apprentissage : progression par morceau, XP et série de jours.
// Le client envoie sa précision et sa vitesse ; les étoiles et l'XP sont recalculées ici.
const {starsFor,xpFor,SPEEDS}=require('../backend/web/learn-core.js');
const {trackFilter,isId}=require('./track-jobs');
const {previewLocked,FREE_LIMIT_MESSAGE}=require('./free-previews');
const {purchaseOf}=require('./song-purchase');

const game=require('./game-events');
const VERSION=/^[a-z0-9_-]{1,24}$/i;
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0));
const fail=(status,message)=>Object.assign(new Error(message),{status});

const dayNumber=day=>Date.UTC(+day.slice(0,4),+day.slice(5,7)-1,+day.slice(8,10))/86400000;
function nextStreak(streak,day){
  if(!streak?.last_day)return {count:1,last_day:day};
  const gap=dayNumber(day)-dayNumber(streak.last_day);
  if(gap<=0)return {count:streak.count,last_day:streak.last_day};
  return {count:gap===1?streak.count+1:1,last_day:day};
}
// Série affichée : elle tombe à 0 si le dernier jour joué est avant-hier ou plus ancien.
const currentStreak=(streak,day)=>!streak?.last_day||!DAY.test(day||'')?{count:streak?.count||0,last_day:streak?.last_day||null}
  :{count:dayNumber(day)-dayNumber(streak.last_day)<=1?streak.count:0,last_day:streak.last_day};

function checkKey({id,version}){
  if(!isId(id))throw fail(400,'Morceau invalide.');
  if(typeof version!=='string'||!VERSION.test(version))throw fail(400,'Version invalide.');
}
async function findJob(db,user,id){
  const job=await db.collection('track_jobs').findOne({...trackFilter(id,user),status:'completed'});
  if(!job)throw fail(404,'Morceau introuvable.');
  if(previewLocked(user,job)&&!await purchaseOf(db,user._id,job._id))throw fail(402,FREE_LIMIT_MESSAGE);
  return job;
}
const progressKey=(user,job,version)=>({user_id:user._id,job_id:job._id,version});

async function saveResult(db,user,input){
  checkKey(input);
  const level=Number(input.level);
  if(!Number.isInteger(level)||level<0||level>500)throw fail(400,'Niveau invalide.');
  if(typeof input.day!=='string'||!DAY.test(input.day))throw fail(400,'Date invalide.');
  const job=await findJob(db,user,input.id);
  if(job.preview_limit){
    // Aperçu : la fin du niveau est obligatoire et doit rester dans les secondes ouvertes.
    const limit=Number(job.preview_duration||job.preview_limit),end=Number(input.end);
    if(input.end===undefined||input.end===null||!Number.isFinite(end)||end<=0||end>limit+.5)throw fail(403,'Niveau hors de ton aperçu.');
  }
  const mic=input.mic===true,boss=input.boss===true;
  const accuracy=clamp(input.accuracy,0,1),speed=clamp(input.speed,SPEEDS[0],1);
  const stars=mic?starsFor(accuracy,speed):0;
  const gained=mic?xpFor({notes:input.notes,accuracy,speed,boss}):0;
  const key=progressKey(user,job,input.version);
  const progress=db.collection('learn_progress');
  await progress.createIndex({user_id:1,job_id:1,version:1},{unique:true}).catch(()=>null);
  const doc=await progress.findOne(key);
  const levels={...(doc?.levels||{})};
  const before=levels[level]||{stars:0,checked:false,best_accuracy:0,best_speed:0,attempts:0,mic:false,completed_at:null};
  const now=new Date();
  const done=stars>0||!mic;
  const after={
    stars:Math.max(before.stars,stars),
    checked:before.checked||!mic,
    best_accuracy:mic?Math.max(before.best_accuracy,accuracy):before.best_accuracy,
    best_speed:mic&&stars>0?Math.max(before.best_speed,speed):before.best_speed,
    attempts:before.attempts+1,
    mic:before.mic||(mic&&stars>0),
    boss,
    completed_at:before.completed_at||(done?now:null)
  };
  levels[level]=after;
  const xp=(doc?.xp||0)+gained;
  // Nombre de niveaux de la carte (calculé par le jeu) : sert à la barre de progression de la page Apprendre.
  const mapSize=Number(input.total);
  const totalLevels=Number.isInteger(mapSize)&&mapSize>0&&mapSize<=500?{total_levels:mapSize}:{};
  await progress.updateOne(key,{$set:{levels,xp,updated_at:now,...totalLevels},$setOnInsert:{unlock_clicks:0,created_at:now}},{upsert:true});
  const users=db.collection('users');
  const account=await users.findOne({_id:user._id});
  const streak=done?nextStreak(account?.learn_streak,input.day):currentStreak(account?.learn_streak,input.day);
  const total=(account?.learn_xp_total||0)+gained;
  await users.updateOne({_id:user._id},{$set:{learn_xp_total:total,...(done?{learn_streak:streak}:{})}});
  if(game.validSession(input.session))await game.record(db,user,job,input,done?'won':'failed').catch(()=>{});
  return {level:after,xp_gained:gained,xp_total:total,streak};
}

async function getProgress(db,user,{id,version,day}){
  checkKey({id,version});
  const job=await findJob(db,user,id);
  const [doc,account]=await Promise.all([db.collection('learn_progress').findOne(progressKey(user,job,version)),
    db.collection('users').findOne({_id:user._id})]);
  return {levels:doc?.levels||{},xp:doc?.xp||0,xp_total:account?.learn_xp_total||0,streak:currentStreak(account?.learn_streak,day)};
}

// Niveau du compte : 250 XP pour passer au niveau 2, puis 250 de plus à chaque niveau (250, 750, 1500…).
const LEVEL_STEP=250;
const xpForLevel=level=>LEVEL_STEP*level*(level-1)/2;
function levelFor(xp){
  const total=Math.max(0,Math.floor(Number(xp)||0));
  let level=1;
  while(xpForLevel(level+1)<=total)level++;
  const floor=xpForLevel(level),ceil=xpForLevel(level+1);
  return {level,xp:total,floor,next:ceil,progress:Math.round((total-floor)/(ceil-floor)*100)/100};
}
const finished=level=>Boolean(level&&(level.stars>0||level.checked));

// Page « Apprendre » : tout ce que le compte a appris, du plus récent au plus ancien.
async function learnOverview(db,user,{day}={}){
  const [account,docs]=await Promise.all([db.collection('users').findOne({_id:user._id}),
    db.collection('learn_progress').find({user_id:user._id}).toArray()]);
  const played=docs.filter(doc=>Object.values(doc.levels||{}).some(finished))
    .sort((a,b)=>new Date(b.updated_at||0)-new Date(a.updated_at||0));
  const jobs=played.length?await db.collection('track_jobs').find({_id:{$in:played.map(doc=>doc.job_id)},user_id:user._id}).toArray():[];
  const byId=new Map(jobs.map(job=>[String(job._id),job]));
  const songs=played.filter(doc=>byId.has(String(doc.job_id))).slice(0,50).map(doc=>{
    const job=byId.get(String(doc.job_id)),levels=Object.values(doc.levels||{});
    const done=levels.filter(finished).length,total=doc.total_levels||null;
    return {id:String(job._id),version:doc.version,title:job.title||'Morceau',instrument:job.instrument||null,
      preview:Boolean(job.preview_limit),done,total,complete:Boolean(total&&done>=total),
      stars:levels.reduce((sum,level)=>sum+(level.stars||0),0),crowns:levels.filter(level=>level.boss&&finished(level)).length,
      xp:doc.xp||0,updated_at:doc.updated_at||null};
  });
  const streak=currentStreak(account?.learn_streak,day);
  return {...levelFor(account?.learn_xp_total||0),streak,played_today:Boolean(DAY.test(day||'')&&streak.last_day===day),
    stars:songs.reduce((sum,song)=>sum+song.stars,0),levels_done:songs.reduce((sum,song)=>sum+song.done,0),
    songs_complete:songs.filter(song=>song.complete).length,songs};
}

async function recordUnlockClick(db,user,{id,version}){
  checkKey({id,version});
  const job=await findJob(db,user,id);
  const key=progressKey(user,job,version),progress=db.collection('learn_progress');
  const doc=await progress.findOne(key),now=new Date();
  await progress.updateOne(key,{$set:{unlock_clicks:(doc?.unlock_clicks||0)+1,updated_at:now},
    $setOnInsert:{levels:{},xp:0,created_at:now}},{upsert:true});
}

const parisDay=date=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(date));
const rate=(part,whole)=>whole?Math.round(part/whole*1000)/10:0;
/**
 * Rétention liée au mode jeu (hors admins) :
 * - joueurs : comptes revenus le lendemain / dans les 7 jours après leur premier jour de jeu
 * - autres : même mesure depuis l'inscription pour les comptes qui n'ont jamais joué (point de comparaison)
 * - séries actives : comptes dont la série de jours est encore en cours (2 jours ou plus)
 */
async function learnRetention(db,since,now=new Date()){
  const [all,users]=await Promise.all([db.collection('learn_progress').find({}).toArray(),
    db.collection('users').find({role:{$ne:'admin'}}).toArray()]);
  const firstPlay=new Map();
  for(const doc of all){
    const days=Object.values(doc.levels||{}).filter(finished).map(level=>level.completed_at||doc.created_at).filter(Boolean).map(parisDay);
    if(!days.length)continue;
    const id=String(doc.user_id),first=days.sort()[0];
    if(!firstPlay.has(id)||first<firstPlay.get(id))firstPlay.set(id,first);
  }
  const today=parisDay(now),sinceDay=parisDay(since);
  const gap=(a,b)=>dayNumber(b)-dayNumber(a);
  const measure=(list,anchor)=>{
    const d1=list.filter(u=>anchor(u)>=sinceDay&&gap(anchor(u),today)>=1);
    const d7=list.filter(u=>anchor(u)>=sinceDay&&gap(anchor(u),today)>=7);
    const seen=u=>(u.seen_days||[]).filter(day=>day>anchor(u));
    const d1Back=d1.filter(u=>seen(u).some(day=>gap(anchor(u),day)===1)).length;
    const d7Back=d7.filter(u=>seen(u).some(day=>gap(anchor(u),day)<=7)).length;
    return {d1:rate(d1Back,d1.length),d1_back:d1Back,d1_cohort:d1.length,d7:rate(d7Back,d7.length),d7_back:d7Back,d7_cohort:d7.length};
  };
  const known=users.filter(u=>u.created_at&&Array.isArray(u.seen_days));
  const players=known.filter(u=>firstPlay.has(String(u._id)));
  const others=known.filter(u=>!firstPlay.has(String(u._id)));
  const streaks=users.map(u=>currentStreak(u.learn_streak,today).count).filter(count=>count>=2);
  return {players:measure(players,u=>firstPlay.get(String(u._id))),others:measure(others,u=>parisDay(u.created_at)),
    streaks_active:streaks.length,best_streak:Math.max(0,...users.map(u=>u.learn_streak?.count||0)),
    levels:users.filter(u=>u.learn_xp_total>0).map(u=>levelFor(u.learn_xp_total).level)};
}

async function learnStats(db,since){
  const docs=await db.collection('learn_progress').find({updated_at:{$gte:since}}).toArray();
  const levels=docs.flatMap(doc=>Object.values(doc.levels||{})).filter(l=>l.stars>0||l.checked);
  return {
    players:new Set(docs.filter(d=>Object.keys(d.levels||{}).length).map(d=>String(d.user_id))).size,
    levels_done:levels.length,
    songs:docs.filter(d=>Object.keys(d.levels||{}).length).length,
    mic_share:levels.length?Math.round(levels.filter(l=>l.mic).length/levels.length*100)/100:0,
    unlock_clicks:docs.reduce((sum,d)=>sum+(d.unlock_clicks||0),0),
    retention:await learnRetention(db,since).catch(error=>{console.error('learn retention:',error?.message);return null;})
  };
}

// /api/learn → /api/jobs?route=learn (pas de nouvelle fonction Vercel).
async function learnRoute(req,res){
  const {authenticated,json}=require('./session');
  const {method}=require('./authorization');
  const {database}=require('./mongodb');
  if(req.method!=='GET'&&req.method!=='POST'){res.setHeader('Allow','GET, POST');return json(res,405,{detail:'Méthode non autorisée.'});}
  if(!method(req,res,req.method))return;
  try{
    const user=await authenticated(req);
    if(!user)return json(res,401,{detail:'Connecte-toi pour enregistrer ta progression.'});
    const db=await database();
    if(req.method==='GET'&&req.query?.overview==='1')return json(res,200,await learnOverview(db,user,req.query||{}));
    if(req.method==='GET')return json(res,200,await getProgress(db,user,req.query||{}));
    const body=req.body||{};
    if(body.action==='event'){
      checkKey(body);
      if(!game.validSession(body.session)||!game.allowed.has(body.event))throw fail(400,'Événement invalide.');
      await game.record(db,user,await findJob(db,user,body.id),body,body.event);
      return json(res,200,{ok:true});
    }
    if(body.action==='unlock'){await recordUnlockClick(db,user,body);return json(res,200,{ok:true});}
    if(body.action==='result')return json(res,200,await saveResult(db,user,body));
    return json(res,400,{detail:'Action invalide.'});
  }catch(error){
    if(error.status)return json(res,error.status,{detail:error.message});
    console.error('learn:',error?.message);
    return json(res,503,{detail:'Progression indisponible. Réessaie un peu plus tard.'});
  }
}

module.exports={nextStreak,saveResult,getProgress,recordUnlockClick,learnStats,learnRoute,currentStreak,learnOverview,learnRetention,levelFor};
