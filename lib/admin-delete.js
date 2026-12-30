'use strict';
const {ObjectId}=require('mongodb');
const {serialize,unseal}=require('./session');
const {purgeAccount}=require('./account-cleanup');
const fail=(detail,status=400)=>({status,detail});
const renewing=m=>m?.active&&!m.gift&&m.tier!=='lifetime'&&!m.cancel_at_period_end;

module.exports=async function remove(db,admin,body){
  if(admin?.role!=='admin')return fail('Accès refusé.',403);
  const {id,reason,action}=body||{};
  if(typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id)||id===String(admin._id)||
    !['test','request','duplicate','other'].includes(reason)||!['review','delete'].includes(action))
    return fail('Compte ou motif invalide.');
  const _id=new ObjectId(id),either={$in:[_id,id]},owner={user_id:either};
  const test=reason==='test';
  async function run(session){
    const opts={session};
    const user=await db.collection('users').findOne({_id},opts);
    if(!user||user.role==='admin'||!user.email)return fail('Compte protégé ou introuvable.',403);
    const memberships=await db.collection('billing_memberships').find({$or:[{account_id:either},{email:user.email}]},opts).toArray();
    if(renewing(user.billing)||memberships.some(renewing))
      return fail('Renouvellement actif. Désactive-le dans Whop avant de supprimer ce compte.',409);
    if(await db.collection('track_jobs').findOne({...owner,status:{$in:['queued','processing','running']}},opts))
      return fail('Une génération est en cours. Réessaie après sa fin.',409);
    const count=name=>db.collection(name).countDocuments(owner,opts);
    const summary={jobs:await count('track_jobs'),visits:await count('analytics_visitors'),
      purchases:await count('song_purchases'),plan:user.billing?.tier||'free'};
    const binding=JSON.stringify([String(admin._id),id,user.email,reason,summary]);
    if(action==='review')return {status:200,email:user.email,summary,
      token:serialize({purpose:'delete-account',binding,until:Date.now()+300000})};
    const proof=unseal(body.token);
    if(proof?.purpose!=='delete-account'||proof.binding!==binding||!(proof.until>Date.now())||
      body.email!==user.email||body.phrase!==(test?'SUPPRIMER TEST':'SUPPRIMER')||body.confirmed!==true)
      return fail('Confirmation invalide ou expirée. Rouvre la fiche et recommence.',409);
    if(test){
      const visitors=await db.collection('analytics_visitors').distinct('_id',owner,opts);
      if(visitors.length)await db.collection('social_import_errors').deleteMany({visitor:{$in:visitors}},opts);
      await db.collection('social_import_errors').deleteMany(owner,opts);
      await db.collection('song_purchases').deleteMany(owner,opts);
    }
    await db.collection('song_checkouts').deleteMany(owner,opts);
    await db.collection('learn_events').deleteMany({user:either},opts);
    await db.collection('feedback_responses').deleteMany({_id:either},opts);
    await db.collection('viral_radar_user_data').deleteMany(owner,opts);
    await purgeAccount(db,_id,{email:user.email,keepVisits:!test,session});
    return {status:200,deleted:true};
  }
  if(action==='review')return run();
  return db.client.withSession(session=>session.withTransaction(()=>run(session)));
};
