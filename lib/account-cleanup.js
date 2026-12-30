'use strict';
/**
 * Removing an account and everything attached to it, in one place:
 * - deleteAccount (the person deletes their own account),
 * - the admin "données orphelines" tool (accounts removed by hand from `users`,
 *   whose songs, unlocks and visits stayed in the other collections).
 */
const {ObjectId}=require('mongodb');
const {stopRenewals}=require('./billing-store');

const asId=value=>value instanceof ObjectId?value:(ObjectId.isValid(String(value))?new ObjectId(String(value)):null);
const escapeRegex=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

/** Deletes every trace of one account (the `users` document last).
 * keepVisits: a real person's visits stay in the funnel, anonymised; test accounts lose them. */
async function purgeAccount(db,rawId,{email=null,keepVisits=true,session}={}){
  const id=asId(rawId);
  if(!id)return null;
  const key=String(id);
  const either={$in:[id,key]};  // some collections store the id as a string
  const jobIds=(await db.collection('track_jobs').find({user_id:either},{projection:{_id:1},session}).toArray()).map(job=>job._id);
  const operations=[
    ()=>db.collection('track_jobs').deleteMany({user_id:either},{session}),
    ()=>db.collection('track_chunks').deleteMany({job_id:{$in:jobIds}},{session}),
    ()=>db.collection('track_audio').deleteMany({job_id:{$in:jobIds}},{session}),
    ()=>db.collection('track_review_audio').deleteMany({job_id:{$in:jobIds}},{session}),
    ()=>db.collection('generations').deleteMany({user_id:either},{session}),
    ()=>db.collection('billing_unlocks').deleteMany({user_id:either},{session}),
    ()=>db.collection('billing_memberships').deleteMany({account_id:either},{session}),
    ()=>db.collection('learn_progress').deleteMany({user_id:either},{session}),
    ()=>db.collection('score_plays').deleteMany({user_id:either},{session}),
    ()=>db.collection('guitar_ballots').deleteMany({_id:{$regex:':'+escapeRegex(key)+'$'}},{session}),
    ()=>db.collection('email_codes').deleteMany({_id:{$in:[`verify:${key}`,...(email?[`reset:${email}`,`resettoken:${email}`]:[])]}},{session}),
    keepVisits
      ?()=>db.collection('analytics_visitors').updateMany({user_id:either},{$unset:{user_id:''}},{session})
      :()=>db.collection('analytics_visitors').deleteMany({user_id:either},{session})
  ];
  // Passwordless challenges are temporary but deleting an account also erases any outstanding sign-in code.
  if(email)operations.push(()=>db.collection('email_codes').deleteMany({purpose:'signin',email},{session}));
  // MongoDB transactions require sequential operations on their session.
  const results=[];
  for(const operation of operations)results.push(await operation());
  const removed=await db.collection('users').deleteOne(session?{_id:id,role:{$ne:'admin'},email}:{_id:id},{session});
  if(session&&removed.deletedCount!==1)throw Error('Account changed');
  return {songs:results[0].deletedCount||0,generations:results[4].deletedCount||0,unlocks:results[5].deletedCount||0,
    visits:results[11].deletedCount??results[11].modifiedCount??0};
}

/** Account ids still referenced by the other collections although `users` no longer has them.
 * Guest previews (track_jobs with guest_expires_at) are never accounts, so they are left out. */
async function findOrphans(db){
  const distinct=(name,field,filter={})=>db.collection(name).distinct(field,filter).catch(()=>[]);
  const lists=await Promise.all([
    distinct('track_jobs','user_id',{guest_expires_at:{$exists:false}}),
    distinct('generations','user_id'),
    distinct('billing_unlocks','user_id'),
    distinct('billing_memberships','account_id'),
    distinct('analytics_visitors','user_id',{user_id:{$exists:true,$ne:null}})
  ]);
  const ids=new Map();
  for(const value of lists.flat()){const id=asId(value);if(id)ids.set(String(id),id);}
  if(!ids.size)return [];
  const existing=new Set((await db.collection('users').find({_id:{$in:[...ids.values()]}},{projection:{_id:1}}).toArray())
    .map(user=>String(user._id)));
  const orphans=[...ids.values()].filter(id=>!existing.has(String(id)));
  return Promise.all(orphans.map(async id=>{
    const key=String(id),either={$in:[id,key]};
    const [songs,visits,memberships]=await Promise.all([
      db.collection('track_jobs').countDocuments({user_id:either}),
      db.collection('analytics_visitors').countDocuments({user_id:either}),
      db.collection('billing_memberships').find({account_id:key},{projection:{_id:1,tier:1,active:1,email:1,cancel_at_period_end:1}}).toArray()
    ]);
    return {id:key,songs,visits,email:memberships.find(m=>m.email)?.email||null,
      renewing:memberships.filter(m=>m.active&&m.tier!=='lifetime'&&!m.cancel_at_period_end).map(m=>m._id)};
  }));
}

/** Admin tool: stops the Whop renewals still attached to deleted accounts, then purges them
 * (test accounts: their visits go too, so the KPIs only count real people). */
async function cleanOrphans(db){
  const orphans=await findOrphans(db);
  const report={accounts:0,songs:0,visits:0,renewals_stopped:0,renewals_failed:[]};
  for(const orphan of orphans){
    try{report.renewals_stopped+=(await stopRenewals(db,{_id:asId(orphan.id),email:null})).length;}
    catch(error){report.renewals_failed.push(orphan.id);continue;}  // never drop the trace of a plan still billing
    const done=await purgeAccount(db,orphan.id,{keepVisits:false});
    report.accounts++;report.songs+=done.songs;report.visits+=done.visits;
  }
  return report;
}

module.exports={purgeAccount,findOrphans,cleanOrphans};
