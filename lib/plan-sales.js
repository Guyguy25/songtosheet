'use strict';
const {tierForPlan,effectiveTier}=require('./billing');
const rates={starter:{monthly:10,annual:78},pro:{monthly:19,annual:148.20},lifetime:{once:99}};
const annual=new Set(['plan_tSyrCMbVC4Tc5','plan_oTt3xxj15qEY0']);
const cents=n=>Math.round(n*100);
const planId=p=>p.variant_id||p.variant?.id||p.plan_id||p.plan?.id;
function periodFor(b,plan,now){
  if(b.tier==='lifetime')return 'once';
  if(plan&&tierForPlan(plan)===b.tier)return annual.has(plan)?'annual':'monthly';
  return new Date(b.period_end)-now>45*86400000?'annual':null;
}

async function readPayments(whop){
  const q=new URLSearchParams({account_id:'biz_7EpgzhL8mQlG1B',status:'paid',first:'100'});
  const payments=[];
  for(let i=0;i<5;i++){
    const page=await whop('/payments?'+q);
    if(!Array.isArray(page?.data))throw Error('Missing payments');
    payments.push(...page.data);
    if(!page.page_info?.has_next_page)return payments;
    if(!page.page_info.end_cursor)break;
    q.set('after',page.page_info.end_cursor);
  }
  throw Error('Incomplete payment history');
}

async function planSales(users,since,now,whop){
  const accounts=new Map(users.filter(u=>u.billing&&!u.billing.gift&&u.role!=='admin'&&(u.billing.membership_id||effectiveTier(u,now)!=='free')).map(u=>[u.billing.membership_id||'local:'+u._id,u]));
  const rows=[],seen=new Set(),latest=new Map(),matched=new Set();
  let payments=[],unavailable=false,mrr=0,unknown=false;
  if(accounts.size&&whop){
    try{payments=await readPayments(whop);}catch{unavailable=true;}
  }else unavailable=accounts.size>0;
  const byId=new Map(users.filter(u=>!u.billing?.gift).map(u=>[String(u._id),u]));
  for(const p of payments){
    const mid=p.membership_id||p.membership?.id,plan=planId(p),tier=tierForPlan(plan);
    const u=accounts.get(mid)||byId.get(p.metadata?.user_id);
    const at=new Date(p.paid_at);
    if(!u||u.role==='admin'||!tier||!p.id||seen.has(p.id)||p.status!=='paid'||!p.paid_at||!(at<=now))continue;
    seen.add(p.id);
    if(accounts.has(mid)){
      matched.add(mid);
      if(!latest.has(mid)||at>latest.get(mid).at)latest.set(mid,{plan,at});
    }
    if(at<since)continue;
    const gross=Number(p.total?.amount??p.total),refund=Number(p.refunded_amount?.amount??p.refunded_amount??0);
    if(!(gross>refund))continue;
    const eur=String(p.total?.currency||p.currency).toUpperCase()==='EUR';
    rows.push({membership_id:mid,learn_ref:p.metadata?.learn_ref,user_id:String(u._id),email:u.email,tier,period:periodFor({tier},plan,now),paid_at:at,
      renewal:p.billing_reason==='subscription_cycle',amount:eur?(cents(gross)-cents(refund))/100:null,estimated:false});
  }
  // Old account records have no variant or payment amount. Never use updated_at as a sale date.
  const missing=[...accounts].filter(([mid,u])=>u.billing.membership_id&&!latest.has(mid)&&effectiveTier(u,now)!=='free');
  if(whop)await Promise.all(missing.slice(0,5).map(async ([mid])=>{
    try{const m=await whop('/memberships/'+encodeURIComponent(mid));latest.set(mid,{plan:planId(m)});}catch{}
  }));
  for(const [mid,u] of accounts){
    const b=u.billing,tier=effectiveTier(u,now);
    if(tier==='free')continue;
    const period=periodFor(b,latest.get(mid)?.plan,now)||(!b.membership_id?'monthly':null);
    const amount=rates[tier]?.[period]??null;
    if(amount==null)unknown=true;
    else if(period!=='once')mrr+=cents(amount)/(period==='annual'?12:1);
    const at=new Date(u.first_paid_at);
    if(!matched.has(mid)&&at>=since&&at<=now&&b.status!=='trialing'){
      rows.push({user_id:String(u._id),email:u.email,tier,period,paid_at:at,amount,estimated:true});
    }
  }
  rows.sort((a,b)=>b.paid_at-a.paid_at);
  return {rows,unavailable,mrr:unknown?null:Math.round(mrr)/100,
    revenue:rows.reduce((n,r)=>n+cents(r.amount||0),0)/100,
    estimated:rows.some(r=>r.estimated),partial:rows.some(r=>r.amount==null)};
}
module.exports={planSales};
