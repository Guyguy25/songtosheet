'use strict';
const test=require('node:test');
const assert=require('node:assert');
const crypto=require('node:crypto');
const path=require('node:path');
const {Readable}=require('node:stream');
const {ObjectId}=require('mongodb');

const root=path.join(__dirname,'..');
const SECRET='ws_endpoint_secret_123';

function load(db){
  for(const id of ['lib/mongodb.js','api/billing.js','lib/billing-store.js','lib/session.js'])delete require.cache[require.resolve(path.join(root,id))];
  require.cache[require.resolve(path.join(root,'lib/mongodb.js'))]={exports:{database:async()=>db,configured:()=>true}};
  return require(path.join(root,'api/billing.js'));
}
function request(body,headers){
  const req=Readable.from([Buffer.from(body)]);
  Object.assign(req,{method:'POST',query:{webhook:'whop'},headers:{host:'tablurio.com',...headers}});
  return req;
}
function response(){
  return {code:0,payload:null,headers:{},setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(p){this.payload=p;return this;}};
}
function signed(body,id='msg_'+crypto.randomUUID()){
  const timestamp=String(Math.floor(Date.now()/1000));
  const mac=crypto.createHmac('sha256',Buffer.from(SECRET)).update(`${id}.${timestamp}.${body}`).digest('base64');
  return {'webhook-id':id,'webhook-timestamp':timestamp,'webhook-signature':'v1,'+mac};
}

// Same in-memory database as the store tests, reduced to what the endpoint touches.
function fakeDb(users){
  const data={users};
  const matches=(doc,filter)=>Object.entries(filter).every(([k,v])=>v instanceof ObjectId?doc[k]?.equals?.(v):doc[k]===v);
  return {data,collection:name=>{
    const docs=data[name]??=[];
    return {createIndex:async()=>null,findOne:async f=>docs.find(d=>matches(d,f))||null,
      insertOne:async d=>{if(docs.some(o=>o._id===d._id))throw Object.assign(new Error('dup'),{code:11000});docs.push(d);},
      updateOne:async(f,u,o={})=>{let d=docs.find(x=>matches(x,f));if(!d&&o.upsert){d={...f};docs.push(d);}if(d){Object.assign(d,u.$set||{});for(const [op,compare] of [['$min',(a,b)=>a<b],['$max',(a,b)=>a>b]])for(const [key,value] of Object.entries(u[op]||{})){const parts=key.split('.');let target=d;for(const part of parts.slice(0,-1))target=target[part]??={};const field=parts.at(-1);if(target[field]==null||compare(value,target[field]))target[field]=value;}}}};
  }};
}

test('an unsigned webhook changes nothing',async()=>{
  process.env.WHOP_WEBHOOK_SECRET=SECRET;
  const db=fakeDb([]);
  const res=response();
  await load(db)(request('{"type":"membership.activated"}',{}),res);
  assert.strictEqual(res.code,401);
  assert.strictEqual(db.data.billing_events,undefined);
});

test('a signed activation gives the account its plan, once',async()=>{
  process.env.WHOP_WEBHOOK_SECRET=SECRET;
  delete process.env.WHOP_API_KEY;
  const account={_id:new ObjectId(),email:'tanguy@example.fr'};
  const db=fakeDb([account]);
  const body=JSON.stringify({type:'membership.activated',data:{id:'mem_1',status:'active',plan:{id:'plan_IDC4CtmdcNpi7'},
    renewal_period_end:Math.floor(Date.now()/1000)+30*86400,metadata:{user_id:String(account._id)}}});
  const headers=signed(body);
  const handler=load(db);
  const res=response();
  await handler(request(body,headers),res);
  assert.strictEqual(res.code,200);
  assert.strictEqual(account.billing.tier,'starter');
  assert.strictEqual(account.billing.active,true);
  const again=response();
  await handler(request(body,headers),again);
  assert.strictEqual(again.payload.duplicate,true);
});

test('API key without member scope (403): the signed webhook still grants the plan',async()=>{
  process.env.WHOP_WEBHOOK_SECRET=SECRET;
  process.env.WHOP_API_KEY='apik_test_without_scope';
  const realFetch=global.fetch;
  global.fetch=async()=>new Response('{"error":{"type":"forbidden"}}',{status:403});
  try{
    const account={_id:new ObjectId(),email:'tanguy@example.fr'};
    const db=fakeDb([account]);
    // No renewal date in the payload either: a monthly Starter still counts as paid.
    const body=JSON.stringify({type:'membership.activated',data:{id:'mem_2',status:'active',plan:{id:'plan_IDC4CtmdcNpi7'},
      metadata:{user_id:String(account._id)}}});
    const res=response();
    await load(db)(request(body,signed(body)),res);
    assert.strictEqual(res.code,200);
    assert.strictEqual(account.billing.tier,'starter');
    assert.strictEqual(account.billing.active,true);
    const end=new Date(account.billing.period_end).getTime();
    assert.ok(end>Date.now()+25*86400e3&&end<Date.now()+40*86400e3);
  }finally{global.fetch=realFetch;delete process.env.WHOP_API_KEY;}
});

test('payment events point to the membership: a refund received as payment.refunded removes the plan',async()=>{
  const account={_id:new ObjectId(),email:'r@b.fr',billing:null};
  const db=fakeDb([account]);
  process.env.WHOP_WEBHOOK_SECRET=SECRET;delete process.env.WHOP_API_KEY;
  const handler=load(db);
  const base={id:'mem_refund',status:'active',plan:{id:'plan_IDC4CtmdcNpi7'},metadata:{user_id:String(account._id)},renewal_period_end:Math.floor(Date.now()/1000)+30*86400};
  const activation=JSON.stringify({type:'membership.activated',data:base});
  let res=response();await handler(request(activation,signed(activation)),res);
  const refund=JSON.stringify({type:'payment.refunded',data:{id:'pay_1',membership:{...base,status:'canceled'}}});
  res=response();await handler(request(refund,signed(refund)),res);
  assert.strictEqual(res.code,200);
  assert.strictEqual(account.billing?.active,false);
});

test('authenticated Whop checkout creation is recorded even without a browser click',async()=>{
  const prevSecret=process.env.AUTH_SESSION_SECRET,prevKey=process.env.WHOP_API_KEY,realFetch=global.fetch;
  process.env.AUTH_SESSION_SECRET='test-session-secret-long-enough';process.env.WHOP_API_KEY='test_whop_key';
  try{
    const account={_id:new ObjectId(),email:'buyer@example.test'};
    const db=fakeDb([account]),handler=load(db);
    const {serialize}=require('../lib/session');
    const req={method:'POST',headers:{host:'tablurio.com',origin:'https://tablurio.com',cookie:'sts_session='+serialize({uid:String(account._id),exp:Date.now()+60000})},body:{action:'checkout',plan:'starter',period:'annual'}};
    global.fetch=async()=>new Response(JSON.stringify({purchase_url:'https://whop.com/checkout/plan_test'}),{status:200});
    const res=response();await handler(req,res);
    assert.strictEqual(res.code,200);
    assert.strictEqual(res.payload.url,'https://whop.com/checkout/plan_test');
    assert.ok(account.payment_tracking.first_checkout_at instanceof Date);
    assert.ok(account.payment_tracking.last_checkout_at instanceof Date);
    const first=account.payment_tracking.first_checkout_at;
    global.fetch=async()=>new Response(JSON.stringify({error:'test failure'}),{status:500});
    const failed=response();await handler(req,failed);
    assert.strictEqual(failed.code,502);
    assert.strictEqual(account.payment_tracking.first_checkout_at,first);
    assert.strictEqual(account.payment_tracking.last_checkout_at,first);
  }finally{
    global.fetch=realFetch;
    if(prevSecret===undefined)delete process.env.AUTH_SESSION_SECRET;else process.env.AUTH_SESSION_SECRET=prevSecret;
    if(prevKey===undefined)delete process.env.WHOP_API_KEY;else process.env.WHOP_API_KEY=prevKey;
  }
});
