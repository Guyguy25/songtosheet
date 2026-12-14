'use strict';
/**
 * Achat à l'unité : « Ce morceau uniquement » à 4,99 € TTC, paiement unique sur Whop.
 *
 * - Testé contre le paywall actuel (test A/B « song-499 ») : chaque compte reçoit un groupe stable,
 *   tiré au hasard la première fois qu'il voit le paywall (témoin : Starter / Pro ; variante : + 4,99 €).
 * - Un achat débloque le morceau entier d'UN aperçu, pour la version choisie (l'utilisateur lance
 *   lui-même « Générer la suite »). Une version en échec peut être relancée sans repayer.
 * - Les 4,99 € sont déductibles d'un abonnement Starter ou Pro pendant 7 jours : un code personnel
 *   à usage unique (Whop, montant fixe, premier paiement) est créé au paiement et affiché au client.
 * - Rien n'est accordé au retour de la page de paiement : seul le webhook signé de Whop compte.
 */
const crypto=require('node:crypto');
const {ObjectId}=require('mongodb');

const TEST='song-499';
const SONG_PRICE=4.99;
const CURRENCY='eur';
const CREDIT_DAYS=7;
const ACCOUNT='biz_7EpgzhL8mQlG1B';
const STARTER_PLAN='plan_IDC4CtmdcNpi7';
// Abonnements sur lesquels le crédit de 4,99 € s'applique (Starter et Pro, mensuel et annuel).
const CREDIT_PLANS=['plan_IDC4CtmdcNpi7','plan_tSyrCMbVC4Tc5','plan_4jV8ToLJhBWKm','plan_oTt3xxj15qEY0'];
const ACTIVE=new Set(['active','trialing','completed','past_due']);
const DAY=86400000;
// Part des comptes qui voient l'offre à l'unité (variante). 0.5 = test A/B 50/50.
const SHARE=Math.min(1,Math.max(0,Number(process.env.SONG_TEST_SHARE??0.5)));

/** Groupe du test, stable pour un compte : même compte, même groupe, à chaque visite. */
function groupOf(userId,share=SHARE){
  const byte=crypto.createHash('sha256').update(`${TEST}:${userId}`).digest()[0];
  return byte<Math.round(share*256)?'oneshot':'control';
}

/** Le groupe du compte, enregistré la première fois qu'il voit le paywall (c'est là que le test commence). */
async function assignGroup(db,user,now=new Date()){
  if(!user||user.guest)return null;
  if(user.role==='admin')return 'oneshot'; // l'admin voit toujours la nouvelle offre, hors statistiques
  const current=user.pricing_test?.name===TEST?user.pricing_test.group:null;
  if(current)return current;
  const group=groupOf(String(user._id));
  await db.collection('users').updateOne({_id:user._id,'pricing_test.name':{$ne:TEST}},
    {$set:{pricing_test:{name:TEST,group,assigned_at:now}}});
  const saved=await db.collection('users').findOne({_id:user._id},{projection:{pricing_test:1}});
  return saved?.pricing_test?.group||group;
}

const previewFilter=(user,id)=>({_id:new ObjectId(id),user_id:user._id,status:'completed',preview_limit:{$exists:true},variant:{$exists:false}});

/** L'achat actif d'un aperçu, ou null. */
function purchaseOf(db,userId,previewId){
  return db.collection('song_purchases').findOne({user_id:userId,preview_id:previewId,active:true});
}

/** Le crédit de 4,99 € encore valable sur le compte (le plus récent), ou null. */
async function creditOf(db,userId,now=new Date()){
  const row=await db.collection('song_purchases').find({user_id:userId,active:true,credit_code:{$type:'string'},credit_until:{$gt:now}})
    .sort({paid_at:-1}).limit(1).next();
  return row?{code:row.credit_code,amount:SONG_PRICE,until:row.credit_until}:null;
}

// Produit Whop de Tablurio (celui des abonnements), pour ranger l'offre à l'unité au même endroit.
let product;
async function productId(whop){
  if(product!==undefined)return product;
  for(const path of [`/variants/${STARTER_PLAN}`,`/plans/${STARTER_PLAN}`]){
    try{
      const data=await whop(path);
      const id=data?.product?.id||data?.product_id||data?.access_pass?.id;
      if(typeof id==='string'&&id.startsWith('prod_')){product=id;return product;}
    }catch{}
  }
  product=null;
  return product;
}

/** POST /api/billing {action:'checkout', plan:'song', preview} : le paiement unique de 4,99 € pour cet aperçu. */
async function songCheckout(db,user,previewId,{whop,origin='https://tablurio.com',variant=null}){
  // Version choisie au moment de payer : au retour, sa suite se génère toute seule.
  const version=typeof variant==='string'&&/^[a-z0-9-]{1,40}$/i.test(variant)?variant:null;
  if(typeof previewId!=='string'||!/^[a-f0-9]{24}$/i.test(previewId))return {status:400,body:{detail:'Morceau inconnu.'}};
  const preview=await db.collection('track_jobs').findOne(previewFilter(user,previewId));
  if(!preview)return {status:404,body:{detail:'Aperçu introuvable.'}};
  // Ne jamais faire payer un morceau dont la suite ne peut plus être générée.
  if(await gone(db)(preview))return {status:409,body:{detail:require('./full-song').GONE_MESSAGE,reason:'audio_gone'}};
  if(await strandedPurchase(db,user._id,preview._id,gone(db)))return {status:409,body:{detail:'Tu as déjà payé un morceau : lance « Générer la suite », il est débloqué sans repayer.',reason:'already_bought'}};
  if(await assignGroup(db,user)!=='oneshot')return {status:403,body:{detail:'Cette offre n’est pas disponible sur ton compte.'}};
  if(await purchaseOf(db,user._id,preview._id))return {status:409,body:{detail:'Tu as déjà débloqué ce morceau.',reason:'already_bought'}};
  const prod=await productId(whop);
  const configuration=await whop('/checkout_configurations',{method:'POST',body:{
    account_id:ACCOUNT,mode:'payment',
    variant:{account_id:ACCOUNT,...(prod?{product_id:prod}:{}),title:'Un morceau entier',
      description:'Paiement unique · aucun abonnement. Débloque le morceau entier d’un aperçu Tablurio.',
      billing_type:'one_time',initial_price:SONG_PRICE,currency:CURRENCY,visibility:'hidden'},
    metadata:{user_id:String(user._id),kind:'song',preview_id:String(preview._id)},
    redirect_url:`${origin}/app/${preview._id}?achat=merci${version?`&version=${encodeURIComponent(version)}`:''}`}});
  const variantId=configuration?.variant?.id||configuration?.plan?.id||null;
  // Le webhook ne reconnaît que les offres créées ici.
  if(typeof variantId==='string')await db.collection('billing_settings').updateOne({_id:'song_variants'},{$addToSet:{ids:variantId}},{upsert:true});
  let url=null;
  try{
    const parsed=new URL(String(configuration?.purchase_url||''),'https://whop.com');
    if(parsed.origin==='https://whop.com'&&parsed.pathname.startsWith('/checkout/'))url=parsed.href;
  }catch{}
  if(!url)return {status:502,body:{detail:'Le service de paiement ne répond pas. Réessaie dans un instant.'}};
  await db.collection('song_checkouts').insertOne({user_id:user._id,preview_id:preview._id,variant_id:variantId,created_at:new Date()}).catch(()=>{});
  return {status:200,body:{url}};
}

const planIdOf=m=>m?.variant_id??m?.variant?.id??m?.plan?.id??m?.plan_id??(typeof m?.plan==='string'?m.plan:null);

/** Code de crédit lisible, sans caractères ambigus : TAB-XXXX-XXXX. */
function creditCode(){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes=crypto.randomBytes(8);
  const part=i=>[...bytes.subarray(i,i+4)].map(b=>alphabet[b%alphabet.length]).join('');
  return `TAB-${part(0)}-${part(4)}`;
}

async function createCredit(whop,until){
  const code=creditCode();
  await whop('/promo_codes',{method:'POST',body:{account_id:ACCOUNT,code,promo_type:'flat_amount',amount_off:SONG_PRICE,
    base_currency:CURRENCY,stock:1,unlimited_stock:false,one_per_customer:true,expires_at:until.toISOString(),
    variant_ids:CREDIT_PLANS,promo_duration_months:1}});
  return code;
}

/**
 * Webhook Whop : si l'adhésion est un achat à l'unité créé par Tablurio, l'enregistre (ou le retire
 * après un remboursement) et renvoie true. Sinon renvoie false (abonnements : traitement habituel).
 */
async function applySongMembership(db,membership,{whop,now=new Date()}={}){
  const meta=membership?.metadata||{};
  if(meta.kind!=='song'||typeof membership?.id!=='string')return false;
  const known=(await db.collection('billing_settings').findOne({_id:'song_variants'}))?.ids||[];
  const planId=planIdOf(membership);
  if(!planId||!known.includes(planId)){console.error('song purchase: unknown variant',planId);return true;}
  if(!/^[a-f0-9]{24}$/i.test(String(meta.user_id||''))||!/^[a-f0-9]{24}$/i.test(String(meta.preview_id||'')))return true;
  const userId=new ObjectId(meta.user_id),previewId=new ObjectId(meta.preview_id);
  const status=String(membership.status||'').toLowerCase();
  const active=ACTIVE.has(status);
  const purchases=db.collection('song_purchases');
  const existing=await purchases.findOne({_id:membership.id});
  const paidAt=existing?.paid_at||(active?now:null);
  const set={user_id:userId,preview_id:previewId,status,active,amount:SONG_PRICE,currency:CURRENCY,variant_id:planId,updated_at:now,
    ...(paidAt?{paid_at:paidAt,credit_until:new Date(paidAt.getTime()+CREDIT_DAYS*DAY)}:{})};
  await purchases.updateOne({_id:membership.id},{$set:set,$setOnInsert:{variant:null}},{upsert:true});
  // Le crédit de 4,99 € vers un abonnement : créé une seule fois, au premier paiement confirmé.
  if(active&&!existing?.credit_code&&whop){
    try{
      const code=await createCredit(whop,set.credit_until);
      await purchases.updateOne({_id:membership.id,credit_code:{$exists:false}},{$set:{credit_code:code}});
    }catch(error){console.error('song purchase: credit code not created',membership.id,error.message);}
  }
  return true;
}

/**
 * « Générer la suite » sans abonnement : utilise l'achat de cet aperçu pour la version choisie.
 * Renvoie {ok:true, release} (release annule si la création échoue) ou {ok:false}.
 */
async function claimSong(db,user,previewId,variant,now=new Date()){
  const purchases=db.collection('song_purchases');
  const claimed=await purchases.findOneAndUpdate(
    {user_id:user._id,preview_id:previewId,active:true,$or:[{variant:null},{variant}]},
    {$set:{variant,used_at:now}},{returnDocument:'before'});
  const row=claimed?.value!==undefined?claimed.value:claimed;
  if(!row)return {ok:false};
  return {ok:true,tier:'song',release:async()=>{
    if(row.variant===null)await purchases.updateOne({_id:row._id,variant},{$set:{variant:null},$unset:{used_at:''}});
  }};
}

/**
 * Un morceau payé sur un aperçu dont le fichier audio n'existe plus (import d'un fichier) :
 * le client réimporte son fichier et l'achat passe sur le nouvel aperçu, sans repayer.
 * `isGone(preview)` dit si l'audio de l'ancien aperçu est perdu (lib/full-song.js).
 */
async function strandedPurchase(db,userId,previewId,isGone){
  const rows=await db.collection('song_purchases').find({user_id:userId,active:true,variant:null}).sort({paid_at:1}).limit(20).toArray();
  for(const row of rows){
    if(String(row.preview_id)===String(previewId))continue;
    const old=await db.collection('track_jobs').findOne({_id:row.preview_id,user_id:userId});
    if(!old||await isGone(old))return row;
  }
  return null;
}

async function claimStrandedSong(db,user,previewId,variant,now=new Date(),isGone){
  const row=await strandedPurchase(db,user._id,previewId,isGone);
  if(!row)return {ok:false};
  const purchases=db.collection('song_purchases');
  const moved=await purchases.findOneAndUpdate({_id:row._id,active:true,variant:null},
    {$set:{preview_id:previewId,moved_from:row.preview_id,moved_at:now,variant,used_at:now}},{returnDocument:'before'});
  const before=moved?.value!==undefined?moved.value:moved;
  if(!before)return {ok:false};
  return {ok:true,tier:'song',release:async()=>{
    await purchases.updateOne({_id:row._id,variant},{$set:{preview_id:row.preview_id,variant:null},$unset:{used_at:'',moved_from:'',moved_at:''}});
  }};
}

const gone=db=>preview=>require('./full-song').sourceOf(db,preview).then(found=>!found);

/** Les morceaux achetés à l'unité par ce compte (page « Mon abonnement »), le plus récent d'abord. */
async function purchasesOf(db,userId,now=new Date()){
  const rows=await db.collection('song_purchases').find({user_id:userId,active:true,paid_at:{$exists:true}}).sort({paid_at:-1}).limit(50).toArray();
  const previews=rows.length?await db.collection('track_jobs').find({_id:{$in:rows.map(r=>r.preview_id)}},{projection:{title:1,source_name:1,instrument:1,full_jobs:1}}).toArray():[];
  const byId=new Map(previews.map(p=>[String(p._id),p]));
  return rows.map(r=>{
    const p=byId.get(String(r.preview_id));
    const full=r.variant&&p?.full_jobs?.[r.variant];
    return {preview:String(r.preview_id),full:full?String(full):null,title:p?.title||p?.source_name||'',instrument:p?.instrument||'',
      amount:r.amount||SONG_PRICE,currency:r.currency||CURRENCY,paid_at:r.paid_at,
      credit:r.credit_code&&r.credit_until>now?{code:r.credit_code,until:r.credit_until}:null};
  });
}

/** Ce que le paywall doit afficher pour ce compte (et cet aperçu, s'il est donné). */
async function offer(db,user,previewId,now=new Date()){
  const group=await assignGroup(db,user,now);
  const id=typeof previewId==='string'&&/^[a-f0-9]{24}$/i.test(previewId)?new ObjectId(previewId):null;
  const preview=id?await db.collection('track_jobs').findOne(previewFilter(user,String(id))):null;
  // Un morceau payé sur un aperçu dont le fichier est perdu compte pour l'aperçu réimporté.
  const bought=preview?Boolean(await purchaseOf(db,user._id,preview._id)||await strandedPurchase(db,user._id,preview._id,gone(db))):false;
  const playable=preview?!await gone(db)(preview):false;
  return {pricing_group:group,song:{price:SONG_PRICE,currency:CURRENCY,available:group==='oneshot'&&playable&&!bought,purchased:bought},
    credit:await creditOf(db,user._id,now)};
}

// ---- Tableau de bord : résultats du test ----
// Hypothèses prudentes (recherche tarifaire) : TVA 20 %, frais Whop jusqu'à 6 % + 0,30 par paiement.
const contribution=price=>Math.max(0,price/1.2-(0.06*price+0.30));
const FIRST_PAYMENT={starter:10,pro:19,lifetime:99};

async function testStats(db,since,admins=new Set(),now=new Date()){
  const users=(await db.collection('users').find({'pricing_test.name':TEST,'pricing_test.assigned_at':{$gte:since}},
    {projection:{pricing_test:1,first_paid_at:1,billing:1}}).toArray()).filter(u=>!admins.has(String(u._id)));
  const ids=users.map(u=>u._id);
  const songs=await db.collection('song_purchases').find({user_id:{$in:ids},paid_at:{$exists:true}}).toArray();
  const groups={control:blank(),oneshot:blank()};
  function blank(){return {viewers:0,song_buyers:0,songs:0,refunded:0,subscribers:0,upgraded_7d:0,revenue:0,contribution:0};}
  for(const user of users){
    const g=groups[user.pricing_test.group];
    if(!g)continue;
    g.viewers++;
    const mine=songs.filter(s=>String(s.user_id)===String(user._id));
    const paid=mine.filter(s=>s.active);
    g.refunded+=mine.length-paid.length;
    if(paid.length){g.song_buyers++;g.songs+=paid.length;g.revenue+=paid.length*SONG_PRICE;g.contribution+=paid.length*contribution(SONG_PRICE);}
    const after=user.first_paid_at&&new Date(user.first_paid_at)>=new Date(user.pricing_test.assigned_at);
    const subscribed=after&&['starter','pro','lifetime'].includes(user.billing?.tier);
    if(subscribed&&!user.billing?.gift){
      const price=FIRST_PAYMENT[user.billing.tier]||0;
      g.subscribers++;g.revenue+=price;g.contribution+=contribution(price);
      const first=paid.map(s=>new Date(s.paid_at)).sort((a,b)=>a-b)[0];
      if(first&&new Date(user.first_paid_at)-first<=CREDIT_DAYS*DAY&&new Date(user.first_paid_at)>=first)g.upgraded_7d++;
    }
  }
  for(const g of Object.values(groups)){
    g.revenue=Math.round(g.revenue*100)/100;g.contribution=Math.round(g.contribution*100)/100;
    g.per_viewer=g.viewers?Math.round(g.contribution/g.viewers*100)/100:0;
    g.payer_rate=g.viewers?Math.round((g.song_buyers+g.subscribers)/g.viewers*1000)/10:0;
    g.subscriber_rate=g.viewers?Math.round(g.subscribers/g.viewers*1000)/10:0;
  }
  return {test:TEST,share:SHARE,price:SONG_PRICE,credit_days:CREDIT_DAYS,groups,
    contribution_unit:{song:Math.round(contribution(SONG_PRICE)*100)/100,starter:Math.round(contribution(10)*100)/100,pro:Math.round(contribution(19)*100)/100}};
}

module.exports={purchasesOf,TEST,SONG_PRICE,CREDIT_DAYS,CREDIT_PLANS,groupOf,assignGroup,purchaseOf,creditOf,songCheckout,applySongMembership,
  claimSong,claimStrandedSong,strandedPurchase,offer,testStats,contribution,creditCode};
