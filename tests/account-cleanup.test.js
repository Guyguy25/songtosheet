'use strict';
const test=require('node:test');
const assert=require('node:assert');
const {ObjectId}=require('mongodb');
const {purgeAccount,findOrphans,cleanOrphans}=require('../lib/account-cleanup.js');
const {stopRenewals}=require('../lib/billing-store.js');

const same=(a,b)=>a instanceof ObjectId||b instanceof ObjectId?String(a)===String(b)&&(a instanceof ObjectId)===(b instanceof ObjectId):a===b;
function test1(actual,cond){
  if(cond instanceof ObjectId||typeof cond!=='object'||cond===null)return same(actual,cond);
  if('$in' in cond)return cond.$in.some(v=>same(actual,v));
  if('$exists' in cond)return (actual!==undefined)===cond.$exists&&(!('$ne' in cond)||actual!==cond.$ne);
  if('$regex' in cond)return new RegExp(cond.$regex).test(String(actual));
  if('$ne' in cond)return !same(actual,cond.$ne);
  return same(actual,cond);
}
const matches=(doc,filter)=>Object.entries(filter).every(([k,v])=>k==='$or'?v.some(p=>matches(doc,p)):test1(doc[k],v));
function fakeDb(seed={}){
  const data=Object.fromEntries(Object.entries(seed).map(([k,v])=>[k,v.map(d=>({...d}))]));
  return {data,collection:name=>{
    const docs=()=>data[name]??=[];
    const remove=f=>{const before=docs().length;data[name]=docs().filter(d=>!matches(d,f));return {deletedCount:before-data[name].length};};
    return {
      findOne:async f=>docs().find(d=>matches(d,f)),
      find:f=>({toArray:async()=>docs().filter(d=>matches(d,f))}),
      countDocuments:async f=>docs().filter(d=>matches(d,f)).length,
      distinct:async(field,f={})=>[...new Map(docs().filter(d=>matches(d,f)&&d[field]!==undefined).map(d=>[String(d[field]),d[field]])).values()],
      deleteMany:async f=>remove(f),
      deleteOne:async f=>remove(f),
      updateOne:async(f,u)=>{const d=docs().find(x=>matches(x,f));if(d)Object.assign(d,u.$set||{});return {modifiedCount:d?1:0};},
      updateMany:async(f,u)=>{let n=0;for(const d of docs())if(matches(d,f)){for(const k of Object.keys(u.$unset||{}))delete d[k];n++;}return {modifiedCount:n};}
    };
  }};
}
function mockWhop(ok=true){
  const calls=[];
  process.env.WHOP_API_KEY='test';
  global.fetch=async(url,init)=>{calls.push({url,init});return {ok,status:ok?200:500,text:async()=>'{}'};};
  return calls;
}

const gone=new ObjectId(),kept=new ObjectId(),guest=new ObjectId(),job=new ObjectId();
const seed=()=>({
  users:[{_id:kept,email:'vrai@ex.fr'}],
  track_jobs:[{_id:job,user_id:gone},{_id:new ObjectId(),user_id:kept},{_id:new ObjectId(),user_id:guest,guest_expires_at:new Date()}],
  track_chunks:[{job_id:job}],
  generations:[{user_id:gone},{user_id:kept}],
  billing_unlocks:[{user_id:gone}],
  billing_memberships:[{_id:'mem_test',account_id:String(gone),email:'test@ex.fr',tier:'pro',active:true,cancel_at_period_end:false},
    {_id:'mem_life',account_id:String(gone),tier:'lifetime',active:true}],
  learn_progress:[{user_id:gone}],
  score_plays:[{user_id:gone}],
  guitar_ballots:[{_id:'youtube:abc:'+String(gone)},{_id:'youtube:abc:'+String(kept)}],
  analytics_visitors:[{_id:'v1',user_id:gone},{_id:'v2',user_id:kept},{_id:'v3'}]
});

test('orphans: deleted accounts are found, guests and existing accounts are not',async()=>{
  const orphans=await findOrphans(fakeDb(seed()));
  assert.deepStrictEqual(orphans.map(o=>o.id),[String(gone)]);
  assert.strictEqual(orphans[0].songs,1);
  assert.deepStrictEqual(orphans[0].renewing,['mem_test']);  // Lifetime never renews
});

test('cleaning stops the Whop renewal, then removes every trace of the test account',async()=>{
  const calls=mockWhop();
  const db=fakeDb(seed());
  const report=await cleanOrphans(db);
  assert.strictEqual(report.renewals_stopped,1);
  assert.match(calls[0].url,/memberships\/mem_test$/);
  assert.strictEqual(JSON.parse(calls[0].init.body).cancel_at_period_end,true);
  for(const name of ['track_chunks','billing_unlocks','billing_memberships','learn_progress','score_plays'])assert.strictEqual(db.data[name].length,0,name);
  assert.strictEqual(db.data.track_jobs.length,2);
  assert.strictEqual(db.data.generations.length,1);
  assert.deepStrictEqual(db.data.guitar_ballots.map(b=>b._id),['youtube:abc:'+String(kept)]);
  assert.deepStrictEqual(db.data.analytics_visitors.map(v=>v._id),['v2','v3']);
});

test('if Whop refuses, the orphan is kept so the plan is not lost from sight',async()=>{
  mockWhop(false);
  const db=fakeDb(seed());
  const report=await cleanOrphans(db);
  assert.deepStrictEqual(report.renewals_failed,[String(gone)]);
  assert.strictEqual(db.data.billing_memberships.length,2);
});

test('a real deleted account keeps its visits, anonymised',async()=>{
  const db=fakeDb(seed());
  await purgeAccount(db,kept,{email:'vrai@ex.fr'});
  assert.strictEqual(db.data.users.length,0);
  assert.strictEqual(db.data.analytics_visitors.length,3);
  assert.ok(!db.data.analytics_visitors.some(v=>String(v.user_id)===String(kept)));
});

test('stopRenewals also covers the plan stored on the account itself, and skips plans already stopping',async()=>{
  const calls=mockWhop();
  const db=fakeDb({billing_memberships:[{_id:'mem_done',account_id:'x',tier:'starter',active:true,cancel_at_period_end:true}]});
  const stopped=await stopRenewals(db,{_id:'x',email:'a@b.fr',billing:{membership_id:'mem_own',tier:'starter',active:true}});
  assert.deepStrictEqual(stopped,['mem_own']);
  assert.strictEqual(calls.length,1);
});

const remove=require('../lib/admin-delete');
const admin={role:'admin',_id:new ObjectId()};
function scenario(){
  process.env.AUTH_SESSION_SECRET='test-only-'.repeat(4);
  const db=fakeDb({...seed(),users:[{_id:gone,email:'test@ex.fr'},{_id:kept,role:'admin'}],
    billing_memberships:[],song_purchases:[{user_id:gone},{user_id:kept}],
    song_checkouts:[{user_id:String(gone)}],learn_events:[{user:String(gone)},{user:String(kept)}],
    social_import_errors:[{visitor:'v1'},{visitor:'v2'}],feedback_responses:[{_id:gone}]});
  db.client={withSession:fn=>fn({withTransaction:cb=>cb()})};
  return db;
}
const review={action:'review',id:String(gone),reason:'test'};
const request=token=>({...review,action:'delete',confirmed:true,email:'test@ex.fr',phrase:'SUPPRIMER TEST',token});
test('admin test purge is scoped to one account and linked visits',async()=>{
  const db=scenario();
  const {token}=await remove(db,admin,review);
  assert.equal((await remove(db,admin,request(token))).deleted,true);
  for(const key of ['users','song_purchases','learn_events','social_import_errors','generations'])assert.equal(db.data[key].length,1,key);
  assert.equal(db.data.social_import_errors[0].visitor,'v2');
  assert.equal(db.data.song_purchases[0].user_id,kept);
  for(const key of ['feedback_responses','song_checkouts','track_chunks'])assert.equal(db.data[key].length,0);
  assert.equal((await remove(db,admin,request(token))).status,403);
});
test('rejects forgery, account changes, protected users and ongoing renewals',async()=>{
  const db=scenario();
  const {token}=await remove(db,admin,review);
  for(const change of [{confirmed:false},{phrase:'SUPPRIMER'},{email:'x'},{token:''},{reason:'other'}])
    assert.equal((await remove(db,admin,{...request(token),...change})).status,409);
  assert.equal((await remove(db,{},review)).status,403);
  assert.equal((await remove(db,admin,{...review,id:String(kept)})).status,403);
  db.data.users[0].billing={active:true,tier:'pro'};
  assert.equal((await remove(db,admin,request(token))).status,409);
  assert.equal(db.data.users.length,2);
});
test('ordinary deletion anonymizes visits and retains purchase records',async()=>{
  const db=scenario(),reason='request';
  const {token}=await remove(db,admin,{...review,reason});
  assert.equal((await remove(db,admin,{...request(token),reason,phrase:'SUPPRIMER'})).deleted,true);
  assert.equal(db.data.analytics_visitors.length,3);
  assert.equal(db.data.analytics_visitors[0].user_id,undefined);
  assert.equal(db.data.song_purchases.length,2);
});
