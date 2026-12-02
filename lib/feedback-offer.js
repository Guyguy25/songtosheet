'use strict';
/**
 * « Ton avis contre un mois de Starter » : campagne email unique envoyée aux comptes gratuits.
 *
 *  - Chaque compte reçoit un lien personnel /avis?u=…&t=… (signé, pas besoin d'être connecté).
 *  - Il répond au questionnaire ; à l'envoi, son compte passe en Starter pendant 30 jours
 *    (un morceau entier par jour), sans Whop ni carte bancaire : users.billing.gift = 'feedback'.
 *  - L'admin envoie la campagne par lots depuis /admin (simulation d'abord), une seule fois par compte.
 *
 * Réponses : collection feedback_responses (_id = id du compte). Envoi : users.feedback_offer.
 */
const crypto=require('node:crypto');
const {ObjectId}=require('mongodb');
const {SITE,emailEnabled,emailLang}=require('./email');
const {effectiveTier}=require('./billing');
const {unsubscribeUrl}=require('./nudges');

const CAMPAIGN='feedback-2026-12';
const GIFT_DAYS=30;
const BATCH=100;            // Resend : 100 emails maximum par appel « batch »
const PER_RUN=300;          // par clic dans l'admin (reste sous la limite de temps de Vercel)
const DAY=86400000;

const secret=()=>process.env.AUTH_SESSION_SECRET||process.env.MONGODB_URI||'tablurio';
const tokenOf=userId=>crypto.createHmac('sha256',secret()).update(`feedback:${CAMPAIGN}:${userId}`).digest('hex').slice(0,32);
function validToken(userId,token){
  const expected=Buffer.from(tokenOf(String(userId)));
  const given=Buffer.from(String(token||''));
  return given.length===expected.length&&crypto.timingSafeEqual(given,expected);
}
const linkOf=(userId,lang)=>`${SITE()}/avis?u=${userId}&t=${tokenOf(String(userId))}${lang==='en'?'&lang=en':''}`;

// Les identifiants restent stables : les réponses sont stockées par identifiant.
const QUESTIONS=[
  {id:'instrument',type:'choice',required:true,label:{fr:'Tu joues de quel instrument ?',en:'Which instrument do you play?'},
    options:{guitar:{fr:'Guitare',en:'Guitar'},piano:{fr:'Piano',en:'Piano'},bass:{fr:'Basse',en:'Bass'},other:{fr:'Autre',en:'Other'}}},
  {id:'level',type:'choice',required:true,label:{fr:'Ton niveau ?',en:'Your level?'},
    options:{beginner:{fr:'Débutant',en:'Beginner'},intermediate:{fr:'Intermédiaire',en:'Intermediate'},advanced:{fr:'Avancé',en:'Advanced'}}},
  {id:'source',type:'choice',required:true,label:{fr:'Comment tu as connu Tablurio ?',en:'How did you hear about Tablurio?'},
    options:{tiktok:{fr:'TikTok',en:'TikTok'},instagram:{fr:'Instagram',en:'Instagram'},youtube:{fr:'YouTube',en:'YouTube'},
      google:{fr:'Recherche Google',en:'Google search'},friend:{fr:'Un ami',en:'A friend'},other:{fr:'Autre',en:'Other'}}},
  {id:'before',type:'choice',required:true,label:{fr:'Avant Tablurio, tu récupérais tes partitions comment ?',en:'Before Tablurio, how did you get your sheet music?'},
    options:{free_sites:{fr:'Sites gratuits',en:'Free websites'},buy:{fr:'Je les achetais',en:'I bought them'},ear:{fr:'À l’oreille',en:'By ear'},
      videos:{fr:'Tutos vidéo',en:'Video tutorials'},nothing:{fr:'Je ne jouais pas de morceaux',en:'I didn’t play songs'}}},
  {id:'hesitation',type:'choice',required:true,label:{fr:'Qu’est-ce qui t’a retenu de prendre une offre ?',en:'What held you back from getting a plan?'},
    options:{price:{fr:'Le prix',en:'The price'},quality:{fr:'Le résultat pas assez juste',en:'The result wasn’t accurate enough'},
      preview_enough:{fr:'L’aperçu de 30 s me suffisait',en:'The 30 s preview was enough'},no_time:{fr:'Pas eu le temps de tester',en:'No time to try it'},
      unclear:{fr:'Je n’ai pas compris les offres',en:'I didn’t understand the plans'},other:{fr:'Autre chose',en:'Something else'}}},
  {id:'disappointed',type:'choice',required:true,label:{fr:'Si Tablurio disparaissait demain, tu serais…',en:'If Tablurio disappeared tomorrow, you would be…'},
    options:{very:{fr:'Très déçu',en:'Very disappointed'},somewhat:{fr:'Un peu déçu',en:'Somewhat disappointed'},not:{fr:'Pas déçu',en:'Not disappointed'}}},
  {id:'worst_song',type:'text',required:false,label:{fr:'Un morceau où le résultat ne t’a pas convaincu ? Dis-nous lequel et pourquoi.',en:'A song where the result didn’t convince you? Tell us which one and why.'}},
  {id:'one_change',type:'text',required:false,label:{fr:'Si tu pouvais changer une seule chose dans Tablurio ?',en:'If you could change one thing in Tablurio?'}},
  {id:'call',type:'choice',required:false,label:{fr:'Ok pour un appel de 15 min avec Tanguy, le fondateur ?',en:'Up for a 15-minute call with Tanguy, the founder?'},
    options:{yes:{fr:'Oui, avec plaisir',en:'Yes, happy to'},no:{fr:'Non merci',en:'No thanks'}}}
];
const TEXT_MAX=1000;

/** Réponses nettoyées, ou une erreur lisible. Pur : facile à tester. */
function cleanAnswers(raw){
  const answers={};
  for(const q of QUESTIONS){
    let value=raw?.[q.id];
    if(q.type==='text'){
      value=typeof value==='string'?value.trim().slice(0,TEXT_MAX):'';
      if(value)answers[q.id]=value;
    }else if(typeof value==='string'&&Object.hasOwn(q.options,value))answers[q.id]=value;
    if(q.required&&!answers[q.id])return {error:`missing:${q.id}`};
  }
  return {answers};
}

/** Le Starter offert, posé sur un compte gratuit. Un compte déjà payant garde son offre. */
function giftBilling(userId,now=new Date()){
  return {membership_id:`gift-${CAMPAIGN}-${userId}`,tier:'starter',status:'gift',active:true,gift:'feedback',
    period_end:new Date(now.getTime()+GIFT_DAYS*DAY),cancel_at_period_end:true,manage_url:null,updated_at:now};
}

/** Qui reçoit la campagne : comptes gratuits, email vérifié, pas désabonnés, pas encore contactés. */
const audienceFilter={role:{$ne:'admin'},email:{$type:'string'},email_verified:{$ne:false},nudges_off:{$ne:true},
  'feedback_offer.campaign':{$ne:CAMPAIGN}};
async function audience(db,now=new Date()){
  const users=await db.collection('users').find(audienceFilter,
    {projection:{email:1,billing:1,role:1,lang:1,lang_chosen:1,country:1,profile:1}}).toArray();
  const free=[],paid=[];
  for(const user of users)(effectiveTier(user,now)==='free'?free:paid).push(user);
  return {free,paid};
}

function message(user,lang){
  const en=lang==='en';
  const name=String(user.profile?.pseudo||'').trim();
  const link=linkOf(String(user._id),lang),unsubscribe=unsubscribeUrl(String(user._id));
  const {TEMPLATES,TEMPLATES_EN}=require('./email');
  const {subject,html,text}=(en?TEMPLATES_EN:TEMPLATES).feedback_offer({name,url:link,unsubscribe});
  return {subject,html,text,unsubscribe};
}

async function sendBatch(items){
  const response=await fetch('https://api.resend.com/emails/batch',{method:'POST',
    headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify(items.map(({to,subject,html,text,unsubscribe})=>({from:process.env.EMAIL_FROM,to:[to],subject,html,text,
      headers:{'List-Unsubscribe':`<${unsubscribe}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}}))),
    signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error(`Resend ${response.status} ${(await response.text()).slice(0,200)}`);
}

/**
 * Envoie la campagne (au plus PER_RUN comptes par appel ; l'admin relance jusqu'à remaining = 0).
 * dryRun : compte sans rien envoyer. Un compte est marqué avant l'envoi de son lot, puis démarqué
 * si Resend refuse le lot : personne ne reçoit le mail deux fois.
 */
async function runCampaign(db,{dryRun=false,now=new Date()}={}){
  const {free,paid}=await audience(db,now);
  const summary={campaign:CAMPAIGN,enabled:emailEnabled(),audience:free.length,excluded_paid:paid.length,sent:0,failed:0,remaining:free.length};
  if(dryRun||!summary.enabled)return summary;
  const users=db.collection('users');
  for(let start=0;start<Math.min(free.length,PER_RUN);start+=BATCH){
    const chunk=free.slice(start,Math.min(start+BATCH,PER_RUN));
    const ids=chunk.map(u=>u._id);
    await users.updateMany({_id:{$in:ids},'feedback_offer.campaign':{$ne:CAMPAIGN}},
      {$set:{feedback_offer:{campaign:CAMPAIGN,sent_at:now}}});
    // Seulement les comptes marqués par CET envoi (un double clic ne renvoie rien).
    const mine=new Set((await users.find({_id:{$in:ids},'feedback_offer.sent_at':now},{projection:{_id:1}}).toArray()).map(u=>String(u._id)));
    const claimed=chunk.filter(u=>mine.has(String(u._id)));
    if(!claimed.length)continue;
    const items=claimed.map(user=>{
      const lang=emailLang(user);
      return {to:user.email,...message(user,lang)};
    });
    try{
      await sendBatch(items);
      summary.sent+=claimed.length;
    }catch(error){
      console.error('campagne avis :',error.message);
      await users.updateMany({_id:{$in:claimed.map(u=>u._id)},'feedback_offer.sent_at':now},{$unset:{feedback_offer:''}});
      summary.failed+=claimed.length;
      break;
    }
    await new Promise(resolve=>setTimeout(resolve,600));
  }
  summary.remaining=Math.max(0,free.length-summary.sent);
  return summary;
}

/** Enregistre les réponses (une seule fois) et offre le mois de Starter si le compte est gratuit. */
async function submit(db,{userId,answers,lang},now=new Date()){
  const _id=new ObjectId(userId);
  const user=await db.collection('users').findOne({_id},{projection:{billing:1,role:1}});
  if(!user)return {status:404};
  const tier=effectiveTier(user,now);
  const reward=tier==='free'?'starter_month':'already_'+tier;
  try{
    await db.collection('feedback_responses').insertOne({_id,campaign:CAMPAIGN,answers,lang:lang==='en'?'en':'fr',
      tier_before:tier,reward,created_at:now});
  }catch(error){
    if(error?.code===11000)return {status:409,already:true};
    throw error;
  }
  let until=null;
  if(reward==='starter_month'){
    const billing=giftBilling(userId,now);
    await db.collection('users').updateOne({_id},{$set:{billing,'feedback_offer.answered_at':now}});
    until=billing.period_end;
  }else{
    await db.collection('users').updateOne({_id},{$set:{'feedback_offer.answered_at':now}});
  }
  return {status:200,reward,until};
}

/** Pour la page /avis : déjà répondu ? */
async function state(db,userId){
  const done=await db.collection('feedback_responses').findOne({_id:new ObjectId(userId)},{projection:{reward:1}});
  return {answered:Boolean(done),reward:done?.reward||null};
}

/** Tableau de l'admin : envoi, réponses, score « très déçu », conversions après le mois offert. */
async function adminStats(db,now=new Date()){
  const [sent,responses,gifted]=await Promise.all([
    db.collection('users').countDocuments({'feedback_offer.campaign':CAMPAIGN}),
    db.collection('feedback_responses').find({campaign:CAMPAIGN}).sort({created_at:-1}).toArray(),
    db.collection('users').find({'billing.gift':'feedback'},{projection:{billing:1,first_paid_at:1}}).toArray()
  ]);
  const emails=new Map((await db.collection('users').find({_id:{$in:responses.map(r=>r._id)}},
    {projection:{email:1,phone:1,profile:1,first_paid_at:1}}).toArray()).map(u=>[String(u._id),u]));
  const count={};
  for(const q of QUESTIONS)if(q.type==='choice'){
    count[q.id]=Object.fromEntries(Object.keys(q.options).map(k=>[k,0]));
    for(const r of responses)if(r.answers?.[q.id])count[q.id][r.answers[q.id]]++;
  }
  const converted=responses.filter(r=>{const u=emails.get(String(r._id));return u?.first_paid_at&&new Date(u.first_paid_at)>=new Date(r.created_at);}).length;
  return {campaign:CAMPAIGN,sent,answered:responses.length,answer_rate:sent?responses.length/sent:0,
    very_disappointed:responses.length?count.disappointed.very/responses.length:0,
    gifts_active:gifted.filter(u=>new Date(u.billing.period_end)>now).length,converted,count,
    labels:Object.fromEntries(QUESTIONS.map(q=>[q.id,{label:q.label.fr,options:q.options?Object.fromEntries(Object.entries(q.options).map(([k,v])=>[k,v.fr])):null}])),
    recent:responses.slice(0,200).map(r=>{const u=emails.get(String(r._id));
      return {email:u?.email||'',phone:r.answers?.call==='yes'?u?.phone||'':'',pseudo:u?.profile?.pseudo||'',at:r.created_at,reward:r.reward,answers:r.answers};})};
}

module.exports={CAMPAIGN,GIFT_DAYS,QUESTIONS,cleanAnswers,giftBilling,validToken,tokenOf,linkOf,runCampaign,submit,state,adminStats,audience};
