'use strict';
/**
 * Tunnel d'acquisition du tableau de bord (onglet « Tunnel »).
 * Une personne = un visiteur réel (navigateur, robots exclus) arrivé sur la période.
 * Les étapes s'emboîtent : chaque étape ne compte que les personnes passées par la précédente.
 *   Landing → A généré un son → A créé un compte → A vu le paywall → A payé
 *   (à côté : « Aperçu écouté en entier », la lecture d'un aperçu gratuit arrivée au bout des 30 s)
 * Les comptes et les paiements viennent de la base (exacts) ; générations et paywall des points de suivi du site.
 */

const {actionsInPeriod}=require('./payment-tracking');
const DAY=86400000;
const pct=(part,whole)=>whole?Math.round(part/whole*1000)/10:0;

/** Ce qu'une personne a fait. ctx : {userById, jobsOf, paying(user)} */
function journey(v,{userById,jobsOf,paying,songsOf,subscribed,paymentActions}){
  const account=v.user_id?userById.get(String(v.user_id)):null;
  const own=v.user_id?jobsOf.get(String(v.user_id))||[]:[];
  // Le compte doit être né après (ou juste avant, 10 min) l'arrivée : un ancien compte n'est pas une inscription.
  const signedUp=Boolean(account&&new Date(account.created_at)>=new Date(new Date(v.first_seen).getTime()-10*60000));
  const paid=Boolean(signedUp&&paying(account));
  const id=String(v.user_id),towards=Boolean(v.steps?.checkout||paymentActions?.towards.has(id));
  const paywall=Boolean(signedUp&&(v.steps?.pricing||paymentActions?.viewed.has(id)||towards||paid));
  return {
    generated:Boolean(v.steps?.preview||own.length),
    account:signedUp,
    preview_end:Boolean(signedUp&&v.steps?.preview_end),
    paywall,
    checkout:Boolean(paywall&&towards),
    paid,
    engaged:Boolean(v.human),
    // Génération réussie (au moins une génération terminée) : un échec ne compte pas comme une valeur reçue.
    generated_ok:own.some(j=>j.status==='completed'),
    // Revenu mesurable sans estimation : achats à l'unité réellement payés. Les abonnés sont comptés à part
    // (le montant encaissé par Whop dépend de la période et des remises, on ne l'invente pas).
    revenue:signedUp&&songsOf?songsOf.get(String(v.user_id))?.amount||0:0,
    subscriber:Boolean(signedUp&&subscribed&&subscribed(account)),
    ...detailOf(own,v)
  };
}

// ---- Diagnostic : où s'arrêtent les comptes qui n'ont pas vu la liste des offres, et le temps d'attente ----
const CHOICE_STEP_END=new Date('2026-12-23T06:30:00Z');
/** Temps d'attente du premier aperçu (s) : depuis la base pour un compte, sinon mesuré dans le navigateur du visiteur. */
function detailOf(own,v){
  const first=[...own].filter(j=>!j.variant).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at))[0]||own[0];
  const fromJob=first&&first.status==='completed'&&first.finished_at&&first.created_at
    ?Math.round((new Date(first.finished_at)-new Date(first.created_at))/1000):null;
  const wait=fromJob!=null&&fromJob>=0?fromJob:Number.isFinite(v?.gen_wait)?v.gen_wait:null;
  return {
    jobs:own.length,
    job_ok:own.some(j=>j.status==='completed'),
    job_failed:own.some(j=>j.status==='failed'),
    played:own.some(j=>(j.plays||0)>0),
    // Aperçus à plusieurs versions (guitare comparée, piano à 3 versions) : jusqu'au 23 décembre 2026, la personne
    // devait d'abord en choisir une. Depuis, la version de l'IA s'ouvre directement : plus d'étape où rester bloqué.
    must_choose:own.some(j=>j.status==='completed'&&new Date(j.created_at)<CHOICE_STEP_END&&(j.guitar_compare===true||Boolean(j.piano_recommendation))),
    chose:own.some(j=>Boolean(j.guitar_choice||j.piano_choice)),
    offer_open:Boolean(v?.steps?.offer_open),
    wait,
    instrument:first?.instrument||'?',
    device:v?.device||'?'
  };
}
const STAGES=[
  ['no_job','Aucune génération liée au compte sur la période'],
  ['gen_failed','Génération ratée'],
  ['gen_pending','Génération jamais terminée (attente, file, abandon)'],
  ['choice_silent','Au choix de version : n’a rien écouté, n’a pas choisi'],
  ['choice_listened','Au choix de version : a écouté, n’a pas choisi'],
  ['not_played','Partition prête, jamais lancée en lecture'],
  ['played','Lecture lancée, aperçu pas écouté jusqu’au bout'],
  ['ended','Aperçu écouté en entier, fenêtre d’offre jamais ouverte'],
  ['offer_open','Fenêtre ouverte, n’a pas cliqué jusqu’aux offres']
];
function stageOf(p){
  if(!p.jobs)return 'no_job';
  if(!p.job_ok)return p.job_failed?'gen_failed':'gen_pending';
  if(p.offer_open)return 'offer_open';
  if(p.must_choose&&!p.chose)return p.played?'choice_listened':'choice_silent';
  if(p.preview_end)return 'ended';
  return p.played?'played':'not_played';
}
// Tranches d'attente avant que la partition soit prête.
const WAITS=[[30,'moins de 30 s'],[60,'30 s à 1 min'],[120,'1 à 2 min'],[300,'2 à 5 min'],[Infinity,'plus de 5 min']];
const waitBucket=s=>WAITS.findIndex(([max])=>s<max);
const median=list=>{if(!list.length)return null;const a=[...list].sort((x,y)=>x-y),m=a.length>>1;return a.length%2?a[m]:Math.round((a[m-1]+a[m])/2);};
const quantile=(list,q)=>{if(!list.length)return null;const a=[...list].sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.floor(q*a.length))];};
function diagnosisOf(people){
  const accounts=people.filter(p=>p.account);
  const stuck=accounts.filter(p=>!p.paywall);
  const count=(list,key)=>{const m={};for(const p of list){const k=p[key]||'?';m[k]=(m[k]||0)+1;}return m;};
  const stages=STAGES.map(([key,label])=>{const list=stuck.filter(p=>stageOf(p)===key);
    return {key,label,count:list.length,share:pct(list.length,stuck.length),by_instrument:count(list,'instrument'),by_device:count(list,'device')};});
  // Attente → ce que les gens ont fait ensuite. Comptes : ont-ils vu les offres ? Tous ceux qui ont généré : ont-ils créé un compte ?
  const waits=WAITS.map(([,label],i)=>{
    const acc=accounts.filter(p=>p.wait!=null&&waitBucket(p.wait)===i);
    const gen=people.filter(p=>p.generated&&p.wait!=null&&waitBucket(p.wait)===i);
    return {label,accounts:acc.length,paywall:acc.filter(p=>p.paywall).length,paywall_rate:pct(acc.filter(p=>p.paywall).length,acc.length),
      paid:acc.filter(p=>p.paid).length,generated:gen.length,account:gen.filter(p=>p.account).length,account_rate:pct(gen.filter(p=>p.account).length,gen.length)};
  });
  const w=list=>list.filter(p=>p.wait!=null).map(p=>p.wait);
  return {accounts:accounts.length,stuck:stuck.length,stages,waits,
    median_wait_paywall:median(w(accounts.filter(p=>p.paywall))),median_wait_stuck:median(w(stuck)),
    median_wait_signed:median(w(people.filter(p=>p.generated&&p.account))),median_wait_left:median(w(people.filter(p=>p.generated&&!p.account))),
    measured:w(people.filter(p=>p.generated)).length,instruments:count(accounts,'instrument'),devices:count(accounts,'device')};
}
/** Durées de génération (s) des aperçus et des morceaux entiers terminés : médiane, 90e centile, plus lente. */
function generationTimes(jobs){
  const out={};
  for(const [key,keep] of [['preview',j=>!j.variant],['full',j=>Boolean(j.variant)]]){
    const s=jobs.filter(j=>keep(j)&&j.status==='completed'&&j.finished_at&&j.created_at&&!j.cached_from)
      .map(j=>Math.round((new Date(j.finished_at)-new Date(j.created_at))/1000)).filter(x=>x>=0);
    out[key]={count:s.length,median:median(s),p90:quantile(s,0.9),max:s.length?Math.max(...s):null,
      failed:jobs.filter(j=>keep(j)&&j.status==='failed').length};
  }
  return out;
}

// Page d'arrivée : accueil (FR/EN), pages outils (SEO), articles « apprendre », le reste (app, tarifs…).
const TOOLS=/^\/(en\/)?(youtube-en-partition|tablature-guitare|partition-piano|mp3-en-partition|spotify-en-partition|deezer-en-partition|musicxml|midi|youtube-to-sheet-music|guitar-tab-generator|piano-sheet-music|mp3-to-sheet-music|spotify-to-sheet-music|deezer-to-sheet-music)\/?$/;
function landingPage(path){
  if(/^\/(en)?\/?$/.test(path))return 'accueil';
  if(TOOLS.test(path))return 'outils';
  if(/^\/(apprendre|en\/learn|blog)/.test(path))return 'articles';
  if(path==='?')return 'inconnue';
  return 'autre';
}

// Langue et pays : FR · zone euro, EN · zone euro, EN · Royaume-Uni, EN · États-Unis, puis le reste.
const EURO=new Set(['FR','BE','LU','DE','AT','NL','IE','IT','ES','PT','FI','GR','SK','SI','EE','LV','LT','MT','CY','HR','MC','AD','SM','VA','ME','XK','RE','GP','MQ','GF','YT','PM','BL','MF']);
function segmentOf(v){
  const lang=v?.lang==='en'?'EN':v?.lang==='fr'?'FR':'?';
  const c=String(v?.country||'').toUpperCase();
  const zone=EURO.has(c)?'zone euro':c==='GB'?'Royaume-Uni':c==='US'?'États-Unis':c&&c!=='??'?'autres pays':'pays inconnu';
  return lang==='?'?`langue inconnue · ${zone}`:`${lang} · ${zone}`;
}

function stepsOf(people){
  const n=key=>people.filter(p=>p[key]).length;
  const landing=people.length,generated=n('generated'),account=n('account'),previewEnd=n('preview_end'),paywall=n('paywall'),checkout=n('checkout'),paid=n('paid');
  const offerOpen=people.filter(p=>p.account&&p.offer_open).length;
  return {
    landing,engaged:n('engaged'),generated,account,preview_end:previewEnd,paywall,checkout,paid,offer_open:offerOpen,offer_open_rate:pct(offerOpen,account),
    // Pourcentages demandés : génération et compte par rapport à la landing, paywall par rapport aux comptes,
    // paiement par rapport au paywall.
    generated_rate:pct(generated,landing),account_rate:pct(account,landing),
    preview_end_rate:pct(previewEnd,account),paywall_rate:pct(paywall,account),checkout_rate:pct(checkout,paywall),paid_rate:pct(paid,paywall),
    // Comptes créés sans avoir généré, et générations sans compte : pour voir où les gens partent.
    account_without_generation:people.filter(p=>p.account&&!p.generated).length,
    generated_without_account:people.filter(p=>p.generated&&!p.account).length,
    checkout_unpaid:people.filter(p=>p.checkout&&!p.paid).length,
    overall_rate:pct(paid,landing)
  };
}

/** Pages SEO : une ligne par page d'arrivée exacte, avec générations réussies, ventes et revenu à l'unité. */
function pagesOf(people){
  const map=new Map();
  for(const p of people){const k=p.landing_page||'?';if(!map.has(k))map.set(k,[]);map.get(k).push(p);}
  return [...map.entries()].map(([page,list])=>{
    const n=key=>list.filter(p=>p[key]).length;
    return {page,landing:list.length,engaged:n('engaged'),generated:n('generated'),generated_ok:n('generated_ok'),account:n('account'),
      paywall:n('paywall'),paid:n('paid'),subscribers:n('subscriber'),
      revenue:Math.round(list.reduce((sum,p)=>sum+(p.revenue||0),0)*100)/100,
      generated_ok_rate:pct(n('generated_ok'),list.length),paid_rate:pct(n('paid'),list.length)};
  }).sort((a,b)=>b.paid-a.paid||b.generated_ok-a.generated_ok||b.landing-a.landing);
}

/** Payants toujours abonnés 1 mois et 3 mois après leur premier paiement (tous les comptes, pas que la période). */
function retentionOf(users,paying,now=new Date()){
  const payers=users.filter(u=>u.first_paid_at);
  const cohort=days=>payers.filter(u=>now-new Date(u.first_paid_at)>=days*DAY);
  const m1=cohort(30),m3=cohort(90);
  const kept=list=>list.filter(u=>paying(u)).length;
  return {payers:payers.length,m1_cohort:m1.length,m1_kept:kept(m1),m1:pct(kept(m1),m1.length),
    m3_cohort:m3.length,m3_kept:kept(m3),m3:pct(kept(m3),m3.length)};
}

// ---- Par période : jour, semaine (lundi → dimanche) et mois, à l'heure de Paris ----
const MONTHS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const parisDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const parisDay=date=>parisDate.format(new Date(date));
const shortDay=key=>`${Number(key.slice(8,10))} ${MONTHS[Number(key.slice(5,7))-1]}`;
function bucketOf(date,unit){
  const day=parisDay(date);
  if(unit==='day')return day;
  if(unit==='month')return day.slice(0,7);
  const d=new Date(day+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7); // lundi de la semaine
  return d.toISOString().slice(0,10);
}
function periodLabel(key,unit){
  if(unit==='day'){const wd=['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'][new Date(key+'T00:00:00Z').getUTCDay()];return `${wd} ${shortDay(key)}`;}
  if(unit==='month')return `${MONTHS[Number(key.slice(5,7))-1]} ${key.slice(0,4)}`;
  const end=new Date(key+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+6);
  return `${shortDay(key)} → ${shortDay(end.toISOString().slice(0,10))}`;
}
// Seuils sous lesquels un taux n'est pas assez solide pour désigner « la meilleure période ».
const MIN={account_rate:20,paywall_rate:10,paid_rate:10};
/** Une ligne par période (de la plus ancienne à la plus récente, périodes vides comprises), et les meilleures. */
function periodsOf(people,now=new Date(),since=null,songs=[],plans=[]){
  // Encaissements datés indépendamment de la première visite, y compris les renouvellements.
  const payments=[];
  for(const [kind,items] of [['songs',songs],['plans',plans]]){
    for(const item of items){
      const at=new Date(item.paid_at);
      if(!item.paid_at||!(at<=now)||(since&&at<since))continue;
      payments.push({kind,at,cents:item.amount==null?null:Math.round(item.amount*100),estimated:item.estimated});
    }
  }
  const out={};
  for(const unit of ['day','week','month']){
    const map=new Map();
    for(const p of people){if(!p.at)continue;const k=bucketOf(p.at,unit);if(!map.has(k))map.set(k,[]);map.get(k).push(p);}
    const totals=new Map();
    for(const payment of payments){
      const k=bucketOf(payment.at,unit);
      const total=totals.get(k)||{songs:0,plans:0,estimated:false,incomplete:false};
      if(Number.isFinite(payment.cents))total[payment.kind]+=payment.cents;
      else total.incomplete=true;
      if(payment.estimated)total.estimated=true;
      totals.set(k,total);
    }
    const keys=[...new Set([...map.keys(),...totals.keys()])].sort();
    if(!keys.length){out[unit]={rows:[],best:{}};continue;}
    // On remplit les trous : un jour sans visiteur est une information.
    const all=[];const current=bucketOf(now,unit);
    const step=k=>{const d=new Date((unit==='month'?k+'-01':k)+'T00:00:00Z');
      if(unit==='day')d.setUTCDate(d.getUTCDate()+1);else if(unit==='week')d.setUTCDate(d.getUTCDate()+7);else d.setUTCMonth(d.getUTCMonth()+1);
      return unit==='month'?d.toISOString().slice(0,7):d.toISOString().slice(0,10);};
    const last=current>keys[keys.length-1]?current:keys[keys.length-1];
    for(let k=keys[0];k<=last&&all.length<800;k=step(k))all.push(k);
    const rows=all.map(k=>{const list=map.get(k)||[];
      // Première période coupée par le début de la fenêtre choisie (ex. mois entamé il y a 90 jours).
      const partial=Boolean(since&&k===all[0]&&bucketOf(since,unit)===k&&parisDay(since)!==(unit==='month'?k+'-01':k));
      const t=totals.get(k);
      const songsCents=t?.songs||0,plansCents=t?.plans||0;
      return {key:k,label:periodLabel(k,unit),current:k===current,partial,...stepsOf(list),
        songs_revenue:songsCents/100,plans_revenue:plansCents/100,revenue:(songsCents+plansCents)/100,
        estimated:Boolean(t?.estimated),incomplete:Boolean(t?.incomplete)};});
    // Meilleures périodes : on écarte la période en cours et une première période coupée (incomplètes) et les taux sur trop peu de monde.
    const done=rows.filter(r=>!r.current&&!r.partial);
    const top=(key,ok=()=>true)=>{const list=done.filter(ok).filter(r=>r[key]>0);return list.length?list.reduce((a,b)=>b[key]>a[key]?b:a).key:null;};
    out[unit]={rows,best:{
      landing:top('landing'),
      account_rate:top('account_rate',r=>r.landing>=MIN.account_rate),
      paywall_rate:top('paywall_rate',r=>r.account>=MIN.paywall_rate),
      paid:top('paid'),
      revenue:top('revenue')
    }};
  }
  return out;
}

/**
 * visitors : visiteurs réels arrivés sur la période (admin exclu). channelOf : canal d'une source.
 * Renvoie le tunnel global, par canal et par source (les 8 plus grosses), et la rétention des payants.
 */
function tunnel(visitors,ctx,{channelOf,users,now=new Date(),since=null,signups=[],visitorOf=new Map(),activityVisits=visitors}){
  const paymentActions=actionsInPeriod(users,activityVisits,since,now);
  ctx={...ctx,paymentActions};
  // Merge linked browsers by account, retaining earliest attribution and observed steps.
  const linked=new Map(),unique=[];
  for(const v of [...visitors].sort((a,b)=>new Date(a.first_seen)-new Date(b.first_seen))){
    const id=v.user_id&&ctx.userById.has(String(v.user_id))?String(v.user_id):null;
    if(!id){unique.push(v);continue;}
    const prior=linked.get(id);
    if(!prior){const copy={...v,steps:{...v.steps}};linked.set(id,copy);unique.push(copy);continue;}
    prior.human=prior.human||v.human;
    for(const [key,value] of Object.entries(v.steps||{}))if(value&&!prior.steps[key])prior.steps[key]=value;
    if(v.last_touch&&(!prior.last_touch||new Date(v.last_touch.at)>new Date(prior.last_touch.at)))prior.last_touch=v.last_touch;
  }
  visitors=unique;
  const people=visitors.map(v=>({...journey(v,ctx),id:v.user_id?String(v.user_id):null,at:v.first_seen,source:v.source||'direct',channel:channelOf(v.source),landing_page:v.landing||'/',segment:segmentOf(v),
    last_channel:v.last_touch?channelOf(v.last_touch.source):null,last_landing:v.last_touch?.landing||null}));
  // Les comptes créés sur la période doivent tous être dans le tunnel, comme dans la carte « Inscriptions » :
  // certains ne sont pas reliés à une visite de la période (première visite plus ancienne, ou navigateur
  // qui bloque le suivi). On les ajoute en s'appuyant sur la base : génération, paiement, et le paywall si on l'a vu.
  const counted=new Set(visitors.filter((v,i)=>people[i].account).map(v=>String(v.user_id)));
  let earlier=0,untracked=0;
  for(const u of signups){
    const id=String(u._id);
    if(counted.has(id))continue;
    const v=visitorOf.get(id);
    if(v)earlier++;else untracked++;
    const paid=Boolean(ctx.paying(u));
    const towards=Boolean(v?.steps?.checkout||paymentActions.towards.has(id));
    const paywall=Boolean(paid||v?.steps?.pricing||paymentActions.viewed.has(id)||towards);
    people.push({id,at:u.created_at,generated:Boolean((ctx.jobsOf.get(id)||[]).length||v?.steps?.preview),account:true,preview_end:Boolean(v?.steps?.preview_end),paywall,
      checkout:Boolean(paywall&&towards),paid,engaged:true,
      generated_ok:(ctx.jobsOf.get(id)||[]).some(j=>j.status==='completed'),
      revenue:ctx.songsOf?ctx.songsOf.get(id)?.amount||0:0,subscriber:Boolean(ctx.subscribed&&ctx.subscribed(u)),
      ...detailOf(ctx.jobsOf.get(id)||[],v),
      last_channel:v?.last_touch?channelOf(v.last_touch.source):null,last_landing:v?.last_touch?.landing||null,
      source:v?.source||'inconnue',channel:v?channelOf(v.source):'inconnue',landing_page:v?.landing||'?',segment:segmentOf(v)});
  }
  const group=key=>{
    const map=new Map();
    for(const p of people){const k=p[key]||'—';if(!map.has(k))map.set(k,[]);map.get(k).push(p);}
    return [...map.entries()].sort((a,b)=>b[1].length-a[1].length).map(([k,list])=>({key:k,...stepsOf(list)}));
  };
  const pages=new Map();
  for(const p of people){
    const page=landingPage(p.landing_page);
    pages.set(page,(pages.get(page)||0)+1);
  }
  // SEO : arrivés par un moteur de recherche à leur première visite (page d'arrivée = première page vue).
  // « Assistés » : première visite venue d'ailleurs, mais une visite ultérieure est venue d'un moteur.
  // On ne relie jamais une requête Google précise à une personne : Google ne transmet pas la requête.
  const organic=people.filter(p=>p.channel==='organic');
  const assisted=people.filter(p=>p.channel!=='organic'&&p.last_channel==='organic').map(p=>({...p,landing_page:p.last_landing||'?'}));
  // Les conversions de la cohorte et les achats datés sont deux métriques différentes.
  const paidUsers=people.filter(p=>p.paid&&p.id).map(p=>p.id);
  const knownUsers=new Map(users.map(u=>[String(u._id),u]));
  const buyerUsers=new Set();
  let payments=0;
  for(const item of [...(ctx.songRows||[]),...(ctx.planRows||[])]){
    const id=String(item.user_id),at=new Date(item.paid_at);
    if(!knownUsers.has(id)||!item.paid_at||!(at<=now)||(since&&at<since))continue;
    buyerUsers.add(id);payments++;
  }
  const olderBuyers=[...buyerUsers].filter(id=>since&&knownUsers.get(id).created_at&&new Date(knownUsers.get(id).created_at)<since);
  return {all:{...stepsOf(people),earlier,untracked},
    paid_users:paidUsers,
    payment_activity:{buyer_users:[...buyerUsers],older_buyer_users:olderBuyers,payments,
      viewed_users:[...paymentActions.viewed],clicked_users:[...paymentActions.clicked],created_users:[...paymentActions.created],towards_users:[...paymentActions.towards]},
    // Comptes derrière le chiffre « Paywall vu » : pour ouvrir leurs fiches depuis le tableau de bord.
    paywall_users:people.filter(p=>p.paywall&&p.id).map(p=>p.id),
    checkout_users:people.filter(p=>p.checkout&&p.id).map(p=>p.id),
    seo_pages:pagesOf(organic),seo_assisted:pagesOf(assisted),channels:group('channel'),sources:group('source').slice(0,8),segments:group('segment'),
    periods:periodsOf(people,now,since,ctx.songRows,ctx.planRows),diagnosis:diagnosisOf(people),landing_pages:Object.fromEntries(pages),retention:retentionOf(users.filter(u=>!u.billing?.gift),ctx.subscribed||ctx.paying,now)};
}

module.exports={diagnosisOf,generationTimes,stageOf,periodsOf,bucketOf,tunnel,journey,stepsOf,retentionOf,landingPage,segmentOf,pagesOf};
