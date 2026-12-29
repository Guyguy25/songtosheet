'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {withOrigin,link,summarize,allowed}=require('../lib/game-events');
const session=require('node:crypto').randomUUID(),user={_id:'a'};
const event=(event,t=1)=>({event,user:'a',at:new Date(t*1000),session,job:'job'});
const data={users:[{id:'a'}],since:new Date(0),generated_at:new Date(20000),sales:[],plans:{rows:[]}};
const sale={user_id:'a',paid_at:new Date(10000),amount:148.2,tier:'pro',membership_id:'mem'};
test('Only a matching authenticated checkout gets a reference, signed callback joins payment',async()=>{
 let checkout,meta;
 const db={collection:()=>({findOne:async q=>q.user==='a'&&q.job==='job'?event('offers'):null,
 insertOne:async v=>{checkout=v;},updateOne:async(q,u)=>{assert.equal(q._id,checkout._id);Object.assign(checkout,u.$set);}})};
 const run=body=>withOrigin(async(path,o)=>{meta=o.body.metadata;return 'ok';},async()=>db,user,body)('/checkout_configurations',{body:{metadata:{user_id:'a'}}});
 await run({plan:'pro'});assert.equal(meta.learn_ref,undefined);
 await run({plan:'song',preview:'other',learn:{id:'job',session}});assert.equal(meta.learn_ref,undefined);
 await run({plan:'pro',learn:{id:'other',session}});assert.equal(meta.learn_ref,undefined);
 await run({plan:'pro',learn:{id:'job',session}});assert.ok(meta.learn_ref);
 await link(db,{id:'mem',metadata:meta});
 checkout.at=new Date(5000);
 const d=summarize({...data,plans:{rows:[sale,{...sale,renewal:true}]}},[checkout]);
 assert.equal(d.revenue,148.2);assert.equal(d.people[0].counts.direct,1);
 assert.ok(!allowed.has('direct')&&!allowed.has('checkout'));
});
test('Listen only, wrong account, wrong plan, purchase before play or after seven days',()=>{
 const d=events=>summarize({...data,plans:{rows:[sale]}},events);
 assert.equal(d([event('listen')]).people[0].counts.after,undefined);
 assert.equal(d([]).people[0].counts.noPlay,1);
 assert.equal(d([event('train',12)]).people[0].counts.after,undefined);
 const a=d([event('challenge'),{...event('checkout'),membership:'mem',plan:'starter'},{...event('open'),user:'admin'}]);
 assert.equal(a.people.length,1);assert.equal(a.people[0].counts.after,1);assert.equal(a.revenue,0);
 const late=summarize({...data,generated_at:new Date(9*86400000),plans:{rows:[{...sale,paid_at:new Date(8*86400000)}]}},[event('train')]);
 assert.equal(late.people[0].counts.after,undefined);
});
test('Unit sale via game, activation estimate separate, old progress kept without double counting',()=>{
 const d=summarize({...data,sales:[{id:'song',user_id:'a',paid_at:new Date(12000),amount:4.99}],plans:{rows:[{...sale,estimated:true}]}},
 [{...event('won'),level:0},{...event('checkout'),membership:'song',plan:'song'}],
 [{user_id:'a',job_id:'job',levels:{0:{completed_at:new Date(1100)}},unlock_clicks:2,updated_at:new Date(1300)}]);
 assert.equal(d.revenue,4.99);assert.equal(d.people[0].counts.activation,1);
 assert.equal(d.people[0].counts.legacy,undefined);assert.equal(d.people[0].legacy,2);
});
test('Legacy single unlock followed by a purchase is not a direct sale or proof of play',()=>{
 const d=summarize({...data,sales:[{id:'song',user_id:'a',paid_at:new Date(10000),amount:4.99}]},[],
 [{user_id:'a',job_id:'job',levels:{},unlock_clicks:1,created_at:new Date(1000),updated_at:new Date(1000)}]);
 assert.equal(d.revenue,0);assert.equal(d.people[0].counts.afterClick,1);
 assert.equal(d.people[0].counts.noPlay,1);assert.equal(d.people[0].history[0].delay,9);
});
test('Telemetry outage cannot block checkout',async()=>{
 const run=withOrigin(async()=>true,async()=>{throw Error();},user,{plan:'starter',learn:{id:'job',session}});
 assert.equal(await run('/checkout_configurations',{body:{metadata:{}}}),true);
});
test('Direct sale distinguishes prior play from opening, listening or playing after checkout',()=>{
 const checkout={...event('checkout',6),membership:'mem',plan:'pro'};
 const run=steps=>summarize({...data,since:new Date(5000),plans:{rows:[sale]}},[...steps,checkout]).people[0];
 assert.equal(run([event('train',2)]).counts.directPlayed,1);
 for(const step of [event('listen'),event('open'),event('challenge',7)]){
   const r=run([step]);assert.equal(r.counts.direct,1);assert.equal(r.counts.directPlayed,undefined);
 }
});
test('Previous window click can explain a later purchase without inflating period clicks',()=>{
 const r=summarize({...data,since:new Date(5000),plans:{rows:[sale]}},[event('unlock')]).people[0];
 assert.equal(r.counts.afterClick,1);assert.equal(r.counts.unlock,undefined);
});
