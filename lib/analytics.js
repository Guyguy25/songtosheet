'use strict';
/**
 * First-party funnel analytics for the admin dashboard.
 * The browser keeps a random visitor id (no cookie, no IP stored) and reports a few steps:
 * page views, real interaction (bots never interact), start, preview launched, preview listened to the end, plan page, checkout.
 * Signups, generations and payments are read from the database itself, so they are exact.
 */
const {musicStats}=require('./music-stats');
const {ObjectId}=require('mongodb');
const {effectiveTier}=require('./billing');
const {retention,parisDay:parisDayOf}=require('./ratings');
const {describe,performanceReport,previewSpeed}=require('./generation-performance');
const {tunnel,generationTimes}=require('./tunnel');
// Une section en erreur ne doit pas faire tomber tout le tableau de bord : elle s'affiche vide et l'erreur part dans les logs.
function safely(name,compute,fallback){
  try{return compute();}catch(error){console.error(`analytics ${name}:`,error);return fallback;}
}

const VISITOR=/^[A-Za-z0-9_-]{16,40}$/;
// pricing = liste des offres affichée (page Tarifs ou 2e écran de la fenêtre) ; offer_open = fenêtre « Débloquer » ouverte
// (1er écran, sans prix ; avant le 21/12/2026 il comptait comme pricing). preview_ready / preview_failed : aperçu visiteur terminé.
const STEPS=new Set(['engaged','start','preview','preview_end','signup_open','offer_open','pricing','checkout','preview_ready','preview_failed','auth_open','auth_oauth_click','auth_oauth_error','auth_email_submit','auth_code_sent','auth_send_error','auth_code_error','auth_complete','auth_claimed','auth_claim_error']);
const BOT=/bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|facebookcatalog|meta-externalagent|meta-externalfetcher|baiduspider|embedly|whatsapp|telegram|discord|curl|wget|python|node-fetch|axios|go-http|java\/|vercel-screenshot|monitor|uptime|scan/i;
const {planSales}=require('./plan-sales');
const {latestPaymentStep}=require('./payment-tracking');
const DAY=86400000;

function clean(value,max=80){
  return typeof value==='string'?value.replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,max):'';
}

function device(ua){
  if(/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua))return 'Tablette';
  if(/Mobi|iPhone|iPod|Android/i.test(ua))return 'Mobile';
  return 'Ordinateur';
}
function os(ua){
  if(/iPhone|iPad|iPod/i.test(ua))return 'iOS';
  if(/Android/i.test(ua))return 'Android';
  if(/Windows/i.test(ua))return 'Windows';
  if(/Mac OS X|Macintosh/i.test(ua))return 'macOS';
  if(/CrOS/i.test(ua))return 'ChromeOS';
  if(/Linux/i.test(ua))return 'Linux';
  return 'Autre';
}
function browser(ua){
  if(/musical_ly|BytedanceWebview|TikTok/i.test(ua))return 'TikTok (in-app)';
  if(/Instagram/i.test(ua))return 'Instagram (in-app)';
  if(/FBAN|FBAV|FB_IAB/i.test(ua))return 'Meta (in-app)';
  if(/Edg\//i.test(ua))return 'Edge';
  if(/OPR\/|Opera/i.test(ua))return 'Opera';
  if(/Firefox|FxiOS/i.test(ua))return 'Firefox';
  if(/SamsungBrowser/i.test(ua))return 'Samsung Internet';
  if(/Chrome|CriOS/i.test(ua))return 'Chrome';
  if(/Safari/i.test(ua))return 'Safari';
  return 'Autre';
}

const REFERRERS=[[/gemini\.google\./,'gemini'],[/tiktok\./,'tiktok'],[/instagram\.|l\.instagram/,'instagram'],[/youtube\.|youtu\.be/,'youtube'],
  [/facebook\.|fb\.me|messenger\./,'meta'],[/(^|\.)t\.co$|twitter\.|x\.com/,'x'],[/google\./,'google'],
  [/bing\./,'bing'],[/duckduckgo\./,'duckduckgo'],[/reddit\./,'reddit'],[/linkedin\./,'linkedin'],[/snapchat\./,'snapchat'],
  [/whop\./,'whop'],[/chatgpt\.|openai\./,'chatgpt'],[/yahoo\./,'yahoo'],[/ecosia\./,'ecosia'],[/qwant\./,'qwant'],
  [/yandex\./,'yandex'],[/search\.brave\./,'brave'],[/startpage\./,'startpage'],[/perplexity\./,'perplexity'],
  [/gemini\.google\./,'gemini'],[/copilot\.microsoft\./,'copilot']];

/** Channel of a source: search engines (SEO), AI assistants, social networks, direct, or another site. */
const SEARCH=new Set(['google','bing','duckduckgo','yahoo','ecosia','qwant','yandex','brave','startpage']);
const AI=new Set(['chatgpt','perplexity','gemini','copilot']);
const SOCIAL=new Set(['tiktok','instagram','meta','facebook','youtube','x','reddit','linkedin','snapchat']);
function channelOf(source){
  const s=String(source||'').toLowerCase();
  if(!s||s==='direct'||s==='inconnue')return 'direct';
  if(SEARCH.has(s))return 'organic';
  if(AI.has(s))return 'ai';
  if(SOCIAL.has(s))return 'social';
  return 'referral';
}

/** Where a visit comes from: the utm_source first, then the in-app browser, then the referrer. */
function sourceOf({utm_source:utm,referrer},ua=''){
  const tagged=clean(utm,40).toLowerCase();
  if(tagged)return tagged;
  if(/musical_ly|BytedanceWebview|TikTok/i.test(ua))return 'tiktok';
  if(/Instagram/i.test(ua))return 'instagram';
  if(/(^|\/\/)(l\.|www\.)?instagram\.com/i.test(String(referrer||'')))return 'instagram';
  // Meta's shared in-app browser (Facebook, Messenger, sometimes Instagram): not Facebook for sure.
  if(/FBAN|FBAV|FB_IAB/i.test(ua))return 'meta';
  let host='';
  try{host=new URL(referrer).hostname.toLowerCase();}catch{}
  if(!host||/(^|\.)tablurio\.com$|songtosheet\.vercel\.app$/.test(host))return 'direct';
  return REFERRERS.find(([pattern])=>pattern.test(host))?.[1]||host.replace(/^www\./,'');
}

/** One report from the browser. user: the signed-in account, if any. */
async function collect(db,req,body,user,now=new Date()){
  const id=body?.visitor;
  if(typeof id!=='string'||!VISITOR.test(id))return {status:400};
  const ua=String(req.headers['user-agent']||'').slice(0,400);
  if(!ua||BOT.test(ua))return {status:204};
  if(body.step==='social_import_error'||body.step==='streaming_import')return require('./social-demand').record(db,req,id,body.platform,user,now);
  const visitors=db.collection('analytics_visitors');
  const step=clean(body.step,20);
  const path=clean(body.path,120)||'/';
  const set={last_seen:now};
  const min={};
  if(STEPS.has(step))min[`steps.${step}`]=now;
  if(step==='engaged')set.human=true;
  // Dernière langue d'interface vue (FR / EN) : tunnel par langue et pays.
  if(body.lang==='fr'||body.lang==='en')set.lang=body.lang;
  // Dernière source non directe (« last non-direct touch ») : la première page vue d'une visite venue d'ailleurs
  // (Google, TikTok…). La source d'origine ($setOnInsert) ne change jamais ; celle-ci suit la dernière arrivée.
  if(step==='view'&&body.entry){
    const source=sourceOf(body,ua);
    if(source!=='direct')set.last_touch={source,landing:path,at:now};
  }
  if(user&&!user.guest){
    set.user_id=user._id;
    if(user.role==='admin')set.admin=true;
  }
  const update={
    $setOnInsert:{_id:id,first_seen:now,landing:path,source:sourceOf(body,ua),
      // TikTok only makes the bio link clickable: an untagged visit from its app comes from there.
      medium:clean(body.utm_medium,40)||(sourceOf(body,ua)==='tiktok'&&!body.utm_source?'bio':''),
      campaign:clean(body.utm_campaign,60),content:clean(body.utm_content,60),referrer:clean(body.referrer,200),
      device:device(ua),os:os(ua),browser:browser(ua),
      country:clean(String(req.headers['x-vercel-ip-country']||''),2).toUpperCase()||'??'},
    $set:set,
    ...(step==='view'?{$inc:{views:1}}:{}),
    ...(Object.keys(min).length?{$min:min}:{}),
    ...latestPaymentStep(step,now)
  };
  await visitors.updateOne({_id:id},update,{upsert:true});
  // Temps d'attente du premier aperçu (secondes, entre la demande et « prêt »), gardé une seule fois.
  const wait=Number(body.wait);
  if(step==='preview_ready'&&Number.isFinite(wait)&&wait>=0&&wait<=3600)
    await visitors.updateOne({_id:id,gen_wait:{$exists:false}},{$set:{gen_wait:Math.round(wait)}});
  return {status:204};
}

const pct=(part,whole)=>whole?Math.round(part/whole*1000)/10:0;
const dayKey=date=>new Date(new Date(date).getTime()+3600000).toISOString().slice(0,10); // Paris (UTC+1)

// Read the originally requested range, never the duration of the generated notes.
function selectedExcerpt(job){
  const {start_ms:start,end_ms:end}=job?.excerpt||{};
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start)return null;
  return {start_ms:start,end_ms:end,kind:start>0?'offset':end===30000?'default':'start'};
}
function excerptSummary(jobs){
  const result={total:0,default:0,start:0,offset:0,unknown:0};
  for(const j of jobs){
    if(!j.preview_limit||j.variant)continue;
    result.total++;
    result[selectedExcerpt(j)?.kind||'unknown']++;
  }
  return result;
}
function excerptTime(ms){
  const seconds=Math.floor(ms/1000);
  return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}${ms%1000?','+String(ms%1000).padStart(3,'0').replace(/0+$/,''):''}`;
}

function chosenInstrument(job,parent){
  if(job?.instrument!=='guitare')return job?.instrument||'—';
  const original=job.variant&&parent?.instrument==='guitare'&&String(parent.user_id)===String(job.user_id)?parent:null;
  const sound=original?original.guitar_sound:job.guitar_sound;
  if(sound==='nylon')return 'guitare-classique';
  // A full job can get the studio default even when the original choice was not recorded.
  if(sound==='studio'&&(!job.variant||original))return 'guitare-acoustique';
  return 'guitare-ancien';
}
function instrumentLabel(key){
  return ({'guitare-ancien':'Guitare (ancien choix)','guitare-acoustique':'Guitare acoustique','guitare-classique':'Guitare classique','piano':'Piano'})[key]||key;
}

/** The dashboard: KPIs, funnel, breakdowns and recent signups for the last `days` days. */
// Comptes de test à sortir des statistiques comme le compte admin (ex. un achat fait soi-même pour tester) :
// variable Vercel STATS_EXCLUDED_EMAILS, emails séparés par des virgules.
const excludedEmails=()=>String(process.env.STATS_EXCLUDED_EMAILS||'').split(/[,;\s]+/).map(e=>e.trim().toLowerCase()).filter(Boolean);
async function stats(db,{days=30}={},now=new Date()){
  const since=new Date(now.getTime()-days*DAY);
  const testEmails=excludedEmails();
  const [visitors,users,jobs]=await Promise.all([
    db.collection('analytics_visitors').find({first_seen:{$gte:since}}).limit(50000).toArray(),
    db.collection('users').find({role:{$ne:'admin'},...(testEmails.length?{email:{$nin:testEmails}}:{})},{projection:{email:1,phone:1,created_at:1,billing:1,first_paid_at:1,payment_tracking:1,profile:1,marketing_consent:1,seen_days:1,last_seen_at:1,role:1}}).toArray(),
    db.collection('track_jobs').find({created_at:{$gte:since}},
      {projection:{user_id:1,created_at:1,finished_at:1,queue_version:1,pipeline_version:1,engine:1,active:1,processing_deadline:1,lease_until:1,source_kind:1,queued_at:1,first_claimed_at:1,claimed_at:1,stage_at:1,stage:1,retries:1,error_message:1,fetch_ms:1,parallel_preview:1,preview_revision:1,audio_attempts:1,audio_checkpoint:1,audio_stats:1,preview_limit:1,variant:1,status:1,instrument:1,guitar_sound:1,guest_expires_at:1,cached_from:1,score_storage:1,cache_ms:1,score_bytes:1,title:1,youtube_id:1,youtube_channel:1,source_name:1,source_content:1,guitar_goal:1,parent_id:1,excerpt:1,plays:1,guitar_compare:1,guitar_choice:1,piano_choice:1,'piano_recommendation.recommended':1}}).toArray()
  ]);
  const admins=new Set((await db.collection('users').find(testEmails.length?{$or:[{role:'admin'},{email:{$in:testEmails}}]}:{role:'admin'},{projection:{_id:1}}).toArray()).map(u=>String(u._id)));
  // Visits recorded before the Meta/Instagram split were labelled 'facebook'.
  for(const v of visitors)if(v.source==='facebook')v.source='meta';
  const real=visitors.filter(v=>!v.admin&&!(v.user_id&&admins.has(String(v.user_id))));
  const humans=real.filter(v=>v.human);
  const userById=new Map(users.map(u=>[String(u._id),u]));
  const jobsOf=new Map();
  const ownJobs=jobs.filter(j=>!admins.has(String(j.user_id)));
  for(const job of ownJobs){
    const key=String(job.user_id);
    if(!jobsOf.has(key))jobsOf.set(key,[]);
    jobsOf.get(key).push(job);
  }
  // Le mois de Starter offert contre un avis n'est pas un paiement.
  const subscribed=u=>effectiveTier(u,now)!=='free'&&!u.billing?.gift;
  // Achats à l'unité (4,99 €, lib/song-purchase.js) : des paiements réels, hors abonnements.
  const songRows=(await db.collection('song_purchases').find({active:true,paid_at:{$exists:true}},
    {projection:{user_id:1,amount:1,paid_at:1,preview_id:1,variant:1,used_at:1,currency:1}}).toArray()).filter(r=>!admins.has(String(r.user_id)));
  const songsOf=new Map();
  for(const r of songRows){
    const key=String(r.user_id);
    const s=songsOf.get(key)||{count:0,amount:0,first_at:null,last_at:null};
    s.count++;s.amount=Math.round((s.amount+(r.amount||0))*100)/100;
    if(!s.first_at||new Date(r.paid_at)<new Date(s.first_at))s.first_at=r.paid_at;
    if(!s.last_at||new Date(r.paid_at)>new Date(s.last_at))s.last_at=r.paid_at;
    songsOf.set(key,s);
  }
  // Payant = abonné OU acheteur d'au moins un morceau.
  const paying=u=>subscribed(u)||songsOf.has(String(u._id));
  const newUsers=users.filter(u=>u.created_at&&new Date(u.created_at)>=since);
  const visitorOfUser=new Map();
  for(const v of real)if(v.user_id&&!visitorOfUser.has(String(v.user_id)))visitorOfUser.set(String(v.user_id),v);

  // Funnel over the human visitors who arrived in the period.
  const reached=v=>{
    const account=v.user_id?userById.get(String(v.user_id)):null;
    const own=v.user_id?jobsOf.get(String(v.user_id))||[]:[];
    const signedUp=Boolean(account&&new Date(account.created_at)>=new Date(new Date(v.first_seen).getTime()-10*60000));
    return {
      start:Boolean(v.steps?.start||v.steps?.preview||own.length),
      preview:Boolean(v.steps?.preview||own.some(j=>j.preview_limit)),
      signup:signedUp,
      full:own.some(j=>j.variant),
      paid:Boolean(account&&signedUp&&paying(account))
    };
  };
  const humanAccounts=new Set();
  const uniqueHumans=humans.filter(v=>{if(!v.user_id)return true;const id=String(v.user_id);if(humanAccounts.has(id))return false;humanAccounts.add(id);return true;});
  const steps=humans.map(reached);
  const count=key=>uniqueHumans.map(reached).filter(s=>s[key]).length;
  const funnel=[
    {key:'visit',label:'Visiteurs (humains)',value:uniqueHumans.length},
    {key:'start',label:'Ont commencé (lien collé, bouton)',value:count('start')},
    {key:'preview',label:'Ont lancé un aperçu',value:count('preview')},
    {key:'signup',label:'Se sont inscrits',value:count('signup')},
    {key:'full',label:'Ont généré un morceau entier',value:count('full')},
    {key:'paid',label:'Sont devenus payants (abonnement ou morceau)',value:count('paid')}
  ].map((step,index,all)=>({...step,rate_from_visit:pct(step.value,all[0].value),rate_from_previous:index?pct(step.value,all[index-1].value):100}));

  // Onglet « Tunnel » : toutes les personnes réelles (robots exclus), étapes emboîtées.

  // Breakdowns of the human visitors, with what each group went on to do.
  const breakdown=field=>{
    const groups=new Map();
    humans.forEach((v,index)=>{
      const key=(field==='channel'?channelOf(v.source):v[field])||'—';
      const group=groups.get(key)||{key,visitors:0,preview:0,signup:0,paid:0};
      group.visitors++;
      if(steps[index].preview)group.preview++;
      if(steps[index].signup)group.signup++;
      if(steps[index].paid)group.paid++;
      groups.set(key,group);
    });
    return [...groups.values()].map(g=>({...g,signup_rate:pct(g.signup,g.visitors)})).sort((a,b)=>b.visitors-a.visitors).slice(0,15);
  };

  // Day by day.
  const series=[];
  for(let t=now.getTime()-(days-1)*DAY;t<=now.getTime();t+=DAY)series.push({day:dayKey(t),visitors:0,signups:0,previews:0,full:0,returns:0});
  const at=new Map(series.map(row=>[row.day,row]));
  for(const v of humans)at.get(dayKey(v.first_seen))&&at.get(dayKey(v.first_seen)).visitors++;
  for(const u of newUsers)at.get(dayKey(u.created_at))&&at.get(dayKey(u.created_at)).signups++;
  for(const j of ownJobs){
    const row=at.get(dayKey(j.created_at));
    if(row)j.variant?row.full++:j.preview_limit&&row.previews++;
  }

  // Comptes revenus un autre jour que leur inscription (jours de passage notés depuis /api/auth/me).
  const back=safely('retours',()=>retention(users,since,now),{returning:0,returning_days:0,d1:0,d1_back:0,d1_cohort:0,d7:0,d7_back:0,d7_cohort:0,by_day:new Map(),list:[]});
  for(const row of series)row.returns=back.by_day.get(row.day)||0;
  const lastJob=new Map();
  for(const j of ownJobs)if(!lastJob.has(String(j.user_id))||new Date(j.created_at)>new Date(lastJob.get(String(j.user_id)).created_at))lastJob.set(String(j.user_id),j);
  const returning={returning:back.returning,returning_days:back.returning_days,d1:back.d1,d1_back:back.d1_back,d1_cohort:back.d1_cohort,
    d7:back.d7,d7_back:back.d7_back,d7_cohort:back.d7_cohort,
    tracked_since:users.some(u=>Array.isArray(u.seen_days))?null:'pas encore de donnée',
    list:back.list.map(row=>{
      const u=userById.get(row.id),own=jobsOf.get(row.id)||[];
      return {...row,plan:u?effectiveTier(u,now):'free',generations:own.length,last_job:lastJob.get(row.id)?.title||''};
    })};

  const previews=ownJobs.filter(j=>j.preview_limit);
  const fulls=ownJobs.filter(j=>j.variant);
  const plans=await planSales(users,since,now,process.env.WHOP_API_KEY?require('./billing-store').whop:null);
  const planBuyers=new Set(plans.rows.map(r=>r.user_id));
  const payingUsers=users.filter(subscribed); // abonnés (les achats à l'unité sont comptés à part)
  const byTier=tier=>payingUsers.filter(u=>effectiveTier(u,now)===tier).length;
  const generatorIds=new Set(ownJobs.filter(j=>!j.guest_expires_at).map(j=>String(j.user_id)));
  const organicSignups=newUsers.filter(u=>channelOf(visitorOfUser.get(String(u._id))?.source)==='organic').length;
  const delivered=ownJobs.filter(j=>j.status==='completed');
  const hits=delivered.filter(j=>j.cached_from);
  const timed=hits.filter(j=>Number.isFinite(j.cache_ms));
  const kpis={
    score_cache:{delivered:delivered.length,hits:hits.length,rate:pct(hits.length,delivered.length),
      full:hits.filter(j=>j.variant).length,preview:hits.filter(j=>j.preview_limit).length,
      r2:hits.filter(j=>j.score_storage==='r2').length,
      measured:timed.length,ms:timed.length?Math.round(timed.reduce((n,j)=>n+j.cache_ms,0)/timed.length):null},
    organic_visitors:humans.filter(v=>channelOf(v.source)==='organic').length,
    organic_signups:organicSignups,
    ai_visitors:humans.filter(v=>channelOf(v.source)==='ai').length,
    visitors:humans.length,
    bots:real.length-humans.length,
    signups:newUsers.length,
    visit_to_signup:pct(newUsers.length,humans.length),
    previews:previews.length,
    guest_previews:previews.filter(j=>j.guest_expires_at).length,
    failed_previews:previews.filter(j=>j.status==='failed').length,
    full_songs:fulls.length,
    cached:ownJobs.filter(j=>j.cached_from).length,
    active_users:generatorIds.size,
    activation:pct(newUsers.filter(u=>(jobsOf.get(String(u._id))||[]).length).length,newUsers.length),
    paying:payingUsers.length,
    starter:byTier('starter'),pro:byTier('pro'),lifetime:byTier('lifetime'),
    new_paying:payingUsers.filter(u=>new Date(u.first_paid_at||u.billing?.updated_at||0)>=since).length,
    signup_to_paid:pct(newUsers.filter(paying).length,newUsers.length),
    mrr:plans.mrr,
    // Achats à l'unité payés sur la période : nombre, acheteurs, montant encaissé (TTC).
    songs_sold:songRows.filter(r=>new Date(r.paid_at)>=since).length,
    song_buyers:new Set(songRows.filter(r=>new Date(r.paid_at)>=since).map(r=>String(r.user_id))).size,
    songs_revenue:Math.round(songRows.filter(r=>new Date(r.paid_at)>=since).reduce((sum,r)=>sum+(r.amount||0),0)*100)/100,
    // Unique customers with an active one-off purchase or first paid subscription in the selected window.
    period_paying:users.filter(u=>planBuyers.has(String(u._id))||songRows.some(r=>String(r.user_id)===String(u._id)&&new Date(r.paid_at)>=since&&new Date(r.paid_at)<=now)).length,
    all_paying:users.filter(paying).length,
    total_users:users.length
  };

  const recent=[...newUsers].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,40).map(u=>{
    const v=visitorOfUser.get(String(u._id));
    const own=jobsOf.get(String(u._id))||[];
    return {created_at:u.created_at,email:u.email,phone:u.phone||'',consent:u.marketing_consent===true,pseudo:u.profile?.pseudo||'',plan:effectiveTier(u,now),
      source:v?.source||'inconnue',content:v?.content||'',device:v?.device||'',country:v?.country||'',
      previews:own.filter(j=>j.preview_limit).length,full:own.filter(j=>j.variant).length};
  });

  // What people generate: latest jobs, and the split by instrument.
  const recentGenerationJobs=[...ownJobs].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));


  // Tous les comptes (hors admin), avec leurs générations depuis toujours : liste « Utilisateurs » du tableau de bord.
  const ids=users.map(u=>u._id);
  const [allJobs,firstVisits]=await Promise.all([
    db.collection('track_jobs').find({},{projection:{user_id:1,created_at:1,preview_limit:1,variant:1,status:1,plays:1,title:1,source_name:1,rating:1,instrument:1,guitar_sound:1,finished_at:1,last_played_at:1,full_jobs:1,parent_id:1,excerpt:1}}).limit(200000).toArray(),
    db.collection('analytics_visitors').find({user_id:{$ne:null}},{projection:{user_id:1,source:1,content:1,device:1,country:1,lang:1,first_seen:1,landing:1,steps:1,last_steps:1,admin:1}}).limit(100000).toArray()
  ]);
  const totals=new Map();
  for(const j of allJobs){
    const key=String(j.user_id);
    const t=totals.get(key)||{previews:0,full:0,failed:0,plays:0,rated:0,rating_sum:0,last_at:null,last_title:''};
    if(j.variant)t.full++;else if(j.preview_limit)t.previews++;
    if(j.status==='failed')t.failed++;
    if(j.preview_limit&&!j.variant&&j.status==='completed')t.preview_ready=true;
    t.plays+=j.plays||0;
    if(j.rating?.score){t.rated++;t.rating_sum+=j.rating.score;}
    if(!t.last_at||new Date(j.created_at)>new Date(t.last_at)){t.last_at=j.created_at;t.last_title=j.title||j.source_name||'';}
    totals.set(key,t);
  }
  const totalOf=totals;
  const firstVisit=new Map();
  for(const v of firstVisits.sort((a,b)=>new Date(a.first_seen)-new Date(b.first_seen)))if(!firstVisit.has(String(v.user_id)))firstVisit.set(String(v.user_id),v);
  // Read-only customer history; no changes to payment or generation records.
  const jobById=new Map(allJobs.map(j=>[String(j._id),j]));
  const choiceOf=j=>chosenInstrument(j,j?.variant&&j.parent_id?jobById.get(String(j.parent_id)):null);
  const instrumentGroups=new Map(['piano','guitare-acoustique','guitare-classique'].map(key=>[key,{key,previews:0,full:0,failed:0,users:new Set()}]));
  for(const j of ownJobs){
    const key=choiceOf(j);
    const g=instrumentGroups.get(key)||{key,previews:0,full:0,failed:0,users:new Set()};
    j.variant?g.full++:g.previews++;
    if(j.status==='failed')g.failed++;
    g.users.add(String(j.user_id));
    instrumentGroups.set(key,g);
  }
  const instruments=[...instrumentGroups.values()].map(g=>({key:g.key,previews:g.previews,full:g.full,failed:g.failed,people:g.users.size}))
    .sort((a,b)=>b.previews-a.previews||b.full-a.full);
  const generations=recentGenerationJobs.map(j=>{
    const account=j.guest_expires_at?null:userById.get(String(j.user_id));
    const v=account?visitorOfUser.get(String(account._id)):null;
    const parent=j.variant&&j.parent_id?jobById.get(String(j.parent_id)):null;
    const original=parent&&String(parent.user_id)===String(j.user_id)?parent:null;
    const perf=describe(j,now);
    return {perf,excerpt:j.variant?selectedExcerpt(original):selectedExcerpt(j),created_at:j.created_at,title:j.title||j.source_name||'Sans titre',instrument:choiceOf(j),
      kind:j.variant?'full':'preview',variant:j.variant||'',status:perf?.failed?'failed':j.status,cached:Boolean(j.cached_from),
      ...(j.cached_from?{cache_ms:Number.isFinite(j.cache_ms)?j.cache_ms:null,score_storage:j.score_storage||null}:{}),
      youtube_id:j.youtube_id||'',content:j.source_content||'',goal:j.guitar_goal||'',
      seconds:j.finished_at&&j.created_at?Math.round((new Date(j.finished_at)-new Date(j.created_at))/1000):null,
      account:account?(account.profile?.pseudo||account.email):'Visiteur sans compte',source:v?.source||''};
  });
  const excerpts=excerptSummary(ownJobs);
  const history=new Map(),sales=[];
  const add=(id,at,label,detail='')=>{
    if(!at||!Number.isFinite(new Date(at).getTime())||!userById.has(id))return;
    if(!history.has(id))history.set(id,[]);
    history.get(id).push({at,label,detail});
  };
  const titleOf=j=>j?.title||j?.source_name||'Titre non enregistré';
  const visitsByUser=new Map();
  for(const v of firstVisits){
    const id=String(v.user_id);
    if(!userById.has(id)||v.admin)continue;
    if(!visitsByUser.has(id))visitsByUser.set(id,[]);
    visitsByUser.get(id).push(v);
    add(id,v.first_seen,'Visite', [v.source,v.content].filter(Boolean).join(' · '));
    for(const [step,label] of Object.entries({start:'Début du parcours',preview:'Aperçu demandé',preview_end:'Fin de l’aperçu',signup_open:'Inscription ouverte',pricing:'Paywall consulté',checkout:'Clic paiement'}))
      add(id,v.steps?.[step],label);
    for(const [step,label] of Object.entries({pricing:'Dernière consultation du paywall',checkout:'Dernier clic paiement'})){
      if(v.last_steps?.[step]&&new Date(v.last_steps[step])>new Date(v.steps?.[step]||0))add(id,v.last_steps[step],label);
    }
  }
  for(const j of allJobs){
    const id=String(j.user_id),title=titleOf(j);
    const excerpt=selectedExcerpt(j);
    const detail=excerpt&&!j.variant?` · Extrait ${excerptTime(excerpt.start_ms)} – ${excerptTime(excerpt.end_ms)}`:j.preview_limit&&!j.variant?' · Extrait non renseigné':'';
    add(id,j.created_at,j.variant?'Morceau entier demandé':'Génération demandée',title+' · '+instrumentLabel(choiceOf(j))+detail);
    add(id,j.finished_at,'Fin de génération',title+' · '+(j.status||''));
    add(id,j.last_played_at,'Dernière lecture',title+' · '+(j.plays||0)+' lecture(s) au total');
    add(id,j.rating?.at,'Avis',title+' · '+j.rating?.score+'/5 '+(j.rating?.comment||''));
  }
  for(const r of songRows){
    const id=String(r.user_id),u=userById.get(id);
    if(!u)continue;
    const candidate=jobById.get(String(r.preview_id));
    const p=candidate&&String(candidate.user_id)===id?candidate:null;
    const fullId=r.variant&&p?.full_jobs?.[r.variant];
    const f0=fullId?jobById.get(String(fullId)):null;
    const f=f0&&String(f0.user_id)===id?f0:null;
    const v=(visitsByUser.get(id)||[]).filter(v=>new Date(v.first_seen)<=new Date(r.paid_at)).sort((a,b)=>new Date(a.first_seen)-new Date(b.first_seen))[0];
    const rating=f?.rating||p?.rating||null;
    sales.push({id:String(r._id),user_id:id,email:u.email,paid_at:r.paid_at,amount:r.amount??null,currency:r.currency||'EUR',title:titleOf(p),instrument:p?instrumentLabel(choiceOf(p)):'',source:v?.source||'',content:v?.content||'',preview_plays:p?.plays??null,full_plays:f?.plays??null,full_status:f?.status||'',used_at:r.used_at||null,rating,rating_scope:f?.rating?'Morceau entier':p?.rating?'Aperçu':''});
    add(id,r.paid_at,'Achat à l’unité',titleOf(p)+' · '+(r.amount??'—')+' €');
    add(id,r.used_at,'Déblocage demandé',titleOf(p));
  }
  sales.sort((a,b)=>new Date(b.paid_at)-new Date(a.paid_at));
  const userList=users.map(u=>{
    const id=String(u._id),t=totalOf.get(id)||{},v=firstVisit.get(id);
    const start=u.created_at?parisDayOf(u.created_at):'';
    const returnDays=(u.seen_days||[]).filter(day=>day>start).length;
    add(id,u.created_at,'Inscription');
    add(id,u.last_seen_at,'Dernier passage');
    add(id,u.first_paid_at,'Premier abonnement enregistré');
    const firstCheckout=u.payment_tracking?.first_checkout_at,lastCheckout=u.payment_tracking?.last_checkout_at;
    add(id,firstCheckout,'Checkout Whop créé (serveur)');
    if(lastCheckout&&new Date(lastCheckout)>new Date(firstCheckout||0))add(id,lastCheckout,'Dernier checkout Whop créé (serveur)');
    const events=(history.get(id)||[]).sort((a,b)=>new Date(b.at)-new Date(a.at));
    return {events:events.slice(0,100),event_count:events.length,id,email:u.email,pseudo:u.profile?.pseudo||'',phone:u.phone||'',consent:u.marketing_consent===true,created_at:u.created_at,
      plan:effectiveTier(u,now),is_paying:paying(u),is_gift:Boolean(u.billing?.gift),checkout_clicked:(visitsByUser.get(id)||[]).some(v=>Boolean(v.steps?.checkout||v.last_steps?.checkout)),checkout_created_at:lastCheckout||firstCheckout||null,paywall_seen:(visitsByUser.get(id)||[]).some(v=>Boolean(v.steps?.pricing||v.steps?.checkout||v.last_steps?.pricing||v.last_steps?.checkout)),source:(v?.source==='facebook'?'meta':v?.source)||'inconnue',content:v?.content||'',device:v?.device||'',country:v?.country||'',
      preview_ready:!!t.preview_ready,previews:t.previews||0,full:t.full||0,failed:t.failed||0,plays:t.plays||0,last_job_at:t.last_at||null,last_job:t.last_title||'',
      last_seen_at:u.last_seen_at||null,return_days:returnDays,song:songsOf.get(id)||null,rated:t.rated||0,rating:t.rated?Math.round(t.rating_sum/t.rated*10)/10:null};
  }).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));

  // Onglet « Tunnel » : personnes réelles arrivées sur la période + tous les comptes créés sur la période.
  const tunnelData=safely('tunnel',()=>tunnel(real,{userById,jobsOf,paying,songsOf,subscribed,songRows,planRows:plans.rows},{channelOf,users,now,since,signups:newUsers,visitorOf:firstVisit,activityVisits:firstVisits}),null);

  // Durées de génération sur la période (y compris les aperçus de visiteurs, hors cache).
  const generationTimesData=safely('durées',()=>generationTimes(ownJobs),null);
  return {days,since,generated_at:now,plans,kpis,funnel,tunnel:tunnelData,preview_speed:previewSpeed(generations.map(x=>x.perf)),performance:performanceReport(generations.map(x=>x.perf)),by_engine:performanceReport(generations.map(x=>x.perf),'engine'),generation_times:generationTimesData,series,recent,generations,music:musicStats(ownJobs),excerpts,instruments,returning,users:userList,sales:sales.filter(r=>new Date(r.paid_at)>=since),
    breakdowns:{channel:breakdown('channel'),source:breakdown('source'),content:breakdown('content'),device:breakdown('device'),country:breakdown('country'),
      os:breakdown('os'),browser:breakdown('browser'),landing:breakdown('landing')}};
}

module.exports={collect,stats,chosenInstrument,sourceOf,channelOf,device,os,browser,BOT,VISITOR};
