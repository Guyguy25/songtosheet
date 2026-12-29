'use strict';
// A payment opened by our API is evidence of a checkout creation, not proof of a page view or charge.
function latestPaymentStep(step,now){
  return step==='pricing'||step==='checkout'?{$max:{['last_steps.'+step]:now}}:{};
}

async function recordCheckoutCreated(db,user,now=new Date()){
  if(!user?._id||user.role==='admin')return false;
  try{
    await db.collection('users').updateOne({_id:user._id},{
      $min:{'payment_tracking.first_checkout_at':now},
      $max:{'payment_tracking.last_checkout_at':now}
    });
    return true;
  }catch(error){
    // Analytics must not prevent a customer from paying.
    console.error('checkout tracking:',error.message);
    return false;
  }
}

// The dashboard always selects a rolling window ending at now. A last-seen timestamp
// is enough to count unique accounts active in that window; older first-only records
// still supply their original timestamps. Repeat events do not inflate the counts.
function actionsInPeriod(users,visits,since,now){
  const known=new Map(users.filter(u=>u.role!=='admin').map(u=>[String(u._id),u]));
  const viewed=new Set(),clicked=new Set(),created=new Set();
  const inside=at=>Boolean(at&&new Date(at)<=now&&(!since||new Date(at)>=since));
  for(const v of visits){
    const id=String(v.user_id);
    if(v.admin||!known.has(id))continue;
    if(inside(v.last_steps?.pricing)||inside(v.steps?.pricing))viewed.add(id);
    if(inside(v.last_steps?.checkout)||inside(v.steps?.checkout))clicked.add(id);
  }
  for(const [id,u] of known){
    if(inside(u.payment_tracking?.last_checkout_at)||inside(u.payment_tracking?.first_checkout_at))created.add(id);
  }
  return {viewed,clicked,created,towards:new Set([...clicked,...created])};
}

module.exports={latestPaymentStep,recordCheckoutCreated,actionsInPeriod};
