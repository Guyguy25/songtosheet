'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {issueChallenge,consumeChallenge,hit,accountForEmail,validEmail,handle,challengeId}=require('../lib/email-signin');
process.env.AUTH_SESSION_SECRET='test-email-signin-secret-only-0123456789';
const NOW=new Date('2026-12-30T12:00:00Z');
function fakeDb(seed=[]){
  const tables=new Map([['users',new Map(seed.map(u=>[u._id,structuredClone(u)]))]]);
  let ids=0;
  const match=(doc,filter)=>Object.entries(filter).every(([k,v])=>{
    if(v&&typeof v==='object'&&!(v instanceof Date)){
      if('$gt' in v)return doc[k]>v.$gt;
      if('$lt' in v)return doc[k]<v.$lt;
    }
    return doc[k]===v;
  });
  const col=name=>{
    const docs=tables.get(name)||new Map();tables.set(name,docs);
    const find=filter=>[...docs.values()].find(doc=>match(doc,filter));
    const clone=doc=>doc?structuredClone(doc):null;
    const apply=(doc,u,insert=false)=>{
      if(insert)Object.assign(doc,u.$setOnInsert||{});
      Object.assign(doc,u.$set||{});
      for(const [k,v] of Object.entries(u.$inc||{}))doc[k]=(doc[k]||0)+v;
      for(const k of Object.keys(u.$unset||{}))delete doc[k];
    };
    return {
      findOne:async filter=>clone(find(filter)),
      insertOne:async doc=>{
        if(name==='users'&&find({email:doc.email}))throw Object.assign(Error('duplicate'),{code:11000});
        const _id=doc._id||'id'+(++ids);if(docs.has(_id))throw Object.assign(Error('duplicate'),{code:11000});
        docs.set(_id,{...structuredClone(doc),_id});return {insertedId:_id};
      },
      findOneAndDelete:async filter=>{const doc=find(filter);if(doc)docs.delete(doc._id);return clone(doc);},
      findOneAndUpdate:async(filter,u,opts={})=>{
        let doc=find(filter),insert=false;
        if(!doc&&opts.upsert){doc={_id:filter._id};docs.set(doc._id,doc);insert=true;}
        if(!doc)return null;apply(doc,u,insert);return clone(doc);
      },
      updateOne:async(filter,u)=>{const doc=find(filter);if(doc)apply(doc,u);return {matchedCount:doc?1:0};},
      deleteOne:async filter=>{const doc=find(filter);if(doc)docs.delete(doc._id);return {deletedCount:doc?1:0};}
    };
  };
  return {collection:col,tables};
}
test('normalizes valid emails and rejects invalid/nonstring input',()=>{
  assert.equal(validEmail('  TEST@Example.com '),'test@example.com');
  for(const x of ['','not-an-email','a@@b.com',{},['a@b.fr']])assert.equal(validEmail(x),null);
});
test('code is bound to the browser challenge and stored only as an HMAC',async()=>{
  const db=fakeDb(),c=await issueChallenge(db,'a@example.com',NOW);
  const stored=db.tables.get('email_codes').get(challengeId(c.token));
  assert.equal(stored.hash.length,64);assert.notEqual(stored.hash,c.code);assert.notEqual(stored._id,c.token);
  assert.deepEqual(await consumeChallenge(db,'a'.repeat(64),c.code,NOW),{reason:'expired'});
  const results=await Promise.all([consumeChallenge(db,c.token,c.code,NOW),consumeChallenge(db,c.token,c.code,NOW)]);
  assert.equal(results.filter(x=>x.email==='a@example.com').length,1);
  assert.equal(results.filter(x=>x.reason==='expired').length,1);
});
test('wrong code locks after five attempts, correct code cannot bypass it; expired codes fail',async()=>{
  const db=fakeDb(),c=await issueChallenge(db,'a@example.com',NOW),bad=c.code==='000000'?'111111':'000000';
  for(let i=0;i<4;i++)assert.equal((await consumeChallenge(db,c.token,bad,NOW)).reason,'wrong');
  assert.equal((await consumeChallenge(db,c.token,bad,NOW)).reason,'locked');
  assert.equal((await consumeChallenge(db,c.token,c.code,NOW)).reason,'locked');
  const next=await issueChallenge(db,'a@example.com',NOW);
  assert.equal((await consumeChallenge(db,next.token,next.code,new Date(+NOW+900001))).reason,'expired');
});
test('atomic rate limiter holds under concurrent requests and opens after a window',async()=>{
  const db=fakeDb();
  const tries=await Promise.all(Array.from({length:25},()=>hit(db,'send-email','a@example.com',5,3600000,NOW)));
  assert.equal(tries.filter(Boolean).length,5);
  assert.equal(await hit(db,'send-email','a@example.com',5,3600000,new Date(+NOW+3600000)),true);
});
test('new account is created only once and has no telephone/password gate',async()=>{
  const db=fakeDb();
  const a=await Promise.all([accountForEmail(db,'a@example.com',{},NOW),accountForEmail(db,'a@example.com',{},NOW)]);
  assert.equal(a.filter(x=>x.created).length,1);
  const user=a[0].user;
  assert.equal(user._id,a[1].user._id);assert.equal(user.signup_method,'email_code');assert.equal(user.email_verified,true);
  assert.equal(user.phone,undefined);assert.equal(user.phone_pending,undefined);assert.equal(user.password_hash,undefined);
});
test('existing verified subscriber keeps identity, password, phone, purchases and provider link',async()=>{
  const user={_id:'member',email:'a@example.com',email_verified:true,password_hash:'old-hash',phone:'+33612345678',billing:{active:true},oauth:{google:'g-1'},phone_pending:true,role:'user'};
  const db=fakeDb([user]);const result=await accountForEmail(db,user.email,{},NOW);
  assert.equal(result.created,false);assert.equal(result.user._id,user._id);assert.equal(result.user.password_hash,user.password_hash);
  assert.deepEqual(result.user.billing,user.billing);assert.deepEqual(result.user.oauth,user.oauth);
  assert.equal(result.user.phone,user.phone);assert.equal(result.user.phone_pending,undefined);
});
test('mailbox proof of an unverified legacy account invalidates old sessions and removes its untrusted password',async()=>{
  const db=fakeDb([{_id:'old',email:'a@example.com',email_verified:false,password_hash:'untrusted'}]);
  const result=await accountForEmail(db,'a@example.com',{},NOW);
  assert.equal(result.user._id,'old');assert.equal(result.user.email_verified,true);assert.equal(result.user.password_hash,undefined);
  assert.deepEqual(result.user.auth_valid_after,NOW);
});
function mockDeps(db,mail,{delivery=true}={}){
  return {
    method:(req,res,v)=>req.method===v&&req.headers.origin==='https://tablurio.com',
    fail:(res,e)=>{throw e;},json:(res,status,data)=>{res.status=status;res.data=data;return data;},
    issue:(res,user)=>res.cookies.push('sts_session='+user._id),
    publicUser:user=>({id:user._id,email_verified:user.email_verified}),readCookie:req=>req.cookie,addCookie:(res,value)=>res.cookies.push(value),
    database:async()=>db,ensureIndexes:async()=>{},cleanGeneration:()=>{},addGeneration:async()=>{},
    clientIp:()=> 'test-ip',sendEmail:async(email,template,data)=>{mail.push({email,template,...data});return {sent:delivery};},
    emailEnabled:()=>true,langOf:()=> 'fr',countryOf:()=> 'FR',langChosen:()=>true,emailLang:()=> 'fr',
    CODE_MESSAGES:{wrong:'Wrong',expired:'Expired',locked:'Locked'}
  };
}
const request=(body,cookie)=>({method:'POST',headers:{origin:'https://tablurio.com'},body,cookie});
const response=()=>({cookies:[]});
test('API round-trip: sends code without account, rejects wrong code, creates session only on valid proof',async()=>{
  const db=fakeDb(),mail=[],d=mockDeps(db,mail),send=response();
  await handle(request({action:'send',email:'a@example.com'}),send,d);
  assert.equal(send.status,200);assert.equal(mail[0].template,'signin');
  assert.deepEqual(send.data,{sent:true});assert.equal(db.tables.get('users').size,0);
  assert.equal(send.cookies.some(c=>c.startsWith('sts_session=')),false);
  assert.match(send.cookies[0],/^tb_email_signin=[a-f0-9]{64}; Path=\/api\/auth\/login; Max-Age=900; HttpOnly; Secure; SameSite=Lax$/);
  const token=send.cookies[0].split(';')[0].split('=')[1],wrong=response();
  await handle(request({action:'verify',code:mail[0].code==='000000'?'111111':'000000'},token),wrong,d);
  assert.equal(wrong.status,400);assert.equal(db.tables.get('users').size,0);assert.deepEqual(wrong.cookies,[]);
  const correct=response();await handle(request({action:'verify',code:mail[0].code},token),correct,d);
  assert.equal(correct.status,200);assert.equal(correct.data.created,true);assert.equal(correct.data.user.email_verified,true);
  assert.equal(db.tables.get('users').size,1);assert.ok(correct.cookies.some(c=>c.startsWith('sts_session=')));
  const replay=response();await handle(request({action:'verify',code:mail[0].code},token),replay,d);
  assert.equal(replay.status,400);assert.deepEqual(replay.cookies,[]);
});
test('delivery failure issues no challenge cookie, creates no account and stores no usable code',async()=>{
  const db=fakeDb(),mail=[],d=mockDeps(db,mail,{delivery:false}),res=response();
  await handle(request({action:'send',email:'a@example.com'}),res,d);
  assert.equal(res.status,503);assert.equal(db.tables.get('users').size,0);assert.equal(db.tables.get('email_codes').size,0);assert.deepEqual(res.cookies,[]);
});
