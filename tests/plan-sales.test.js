const test=require('node:test');
const assert=require('node:assert/strict');
const {planSales}=require('../lib/plan-sales');
const now=new Date('2026-12-27T18:00Z'),since=new Date(now-86400000);
const user={_id:'a',first_paid_at:now,billing:{membership_id:'mem',active:true,tier:'pro',period_end:'2027-12-27'}};
const p={id:'pay',membership_id:'mem',variant_id:'plan_oTt3xxj15qEY0',paid_at:now,status:'paid',total:{amount:'148.20',currency:'eur'}};
test('Annual plan, monthly equivalent and unique payment IDs',async()=>{
 const r=await planSales([user],since,now,async()=>({data:[p,p,{...p,id:'song',variant_id:'other'},{...p,id:'failed',status:'open'}]}));
 assert.equal(r.mrr,12.35);assert.equal(r.revenue,148.20);assert.equal(r.rows.length,1);assert.equal(r.estimated,false);
});
test('Missing Whop permissions: explicit estimate only on first activation',async()=>{
 const r=await planSales([user],since,now,async()=>{throw Error()});
 assert.ok(r.unavailable&&r.estimated);assert.equal(r.revenue,148.2);assert.equal(r.rows[0].period,'annual');
 assert.equal((await planSales([{...user,first_paid_at:new Date(0)}],since,now)).rows.length,0);
});
test('No fallback on refunds or older sales, no gifts',async()=>{
 for(const pay of [{...p,refunded_amount:p.total},{...p,paid_at:new Date(0)}]){
 const r=await planSales([user,{_id:'b',billing:{...user.billing,gift:true}}],since,now,async()=>({data:[pay]}));
 assert.equal(r.rows.length,0);
 }
});
test('Monthly renewal respects amount actually paid',async()=>{
 const r=await planSales([user],since,now,async()=>({data:[{...p,variant_id:'plan_4jV8ToLJhBWKm',billing_reason:'subscription_cycle',total:{currency:'eur',amount:'14.01'}}]}));
 assert.equal(r.mrr,19);assert.equal(r.revenue,14.01);assert.ok(r.rows[0].renewal);
});
