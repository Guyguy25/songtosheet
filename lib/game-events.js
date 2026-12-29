'use strict';
const {randomUUID}=require('node:crypto');
const validSession=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/i.test(s);
const allowed=new Set(['open','error','map','listen','train','challenge','unlock','offers','close','pay']);
const plans=new Set(['starter','pro','song']);
const day=86400000;
let index;
function events(db){return db.collection('learn_events');}

async function record(db,user,job,input,event){
  const c=events(db);
  index??=Promise.all([c.createIndex({at:1}),c.createIndex({user:1,session:1,at:-1})]).catch(()=>{index=null;});
  await c.insertOne({user:String(user._id),job:String(job._id),session:input.session,event,at:new Date(),
    title:String(job.title||'').slice(0,160),instrument:String(job.instrument||'').slice(0,24),version:input.version,
    level:Number.isInteger(input.level)&&input.level>=0&&input.level<=500?input.level:null,mic:input.mic===true,
    ...(event==='pay'&&plans.has(input.plan)?{plan:input.plan,period:input.plan==='song'?'once':input.period==='annual'?'annual':'monthly'}:{})});
}

// Add a unique reference only for a recent, authenticated game dialog on this account and song.
function withOrigin(whop,database,user,body){
  const {learn,plan,period,preview}=body||{};
  if(!validSession(learn?.session)||typeof learn.id!=='string'||!plans.has(plan)||(plan==='song'&&preview!==learn.id))return whop;
  return async(path,options)=>{
    if(path!=='/checkout_configurations'||!options?.body?.metadata)return whop(path,options);
    try{
      const c=events(await database()),at=new Date();
      const key={user:String(user._id),session:learn.session,job:learn.id};
      const source=await c.findOne({...key,event:{$in:['offers','unlock']},at:{$gte:new Date(+at-3600000)}},{sort:{at:-1}});
      if(source){
        const ref=randomUUID();
        await c.insertOne({...key,_id:ref,event:'checkout',at,title:source.title,instrument:source.instrument,
          plan,period:plan==='song'?'once':period==='annual'?'annual':'monthly'});
        options.body.metadata.learn_ref=ref;
      }
    }catch{/* Tracking must never prevent checkout. */}
    return whop(path,options);
  };
}
async function link(db,membership){
  const meta=membership.metadata;
  if(!validSession(meta?.learn_ref)||typeof meta.user_id!=='string'||typeof membership.id!=='string')return;
  await events(db).updateOne({_id:meta.learn_ref,user:meta.user_id,event:'checkout'},
    {$set:{membership:membership.id}});
}

async function report(db,data){
  const since=new Date(data.since),now=new Date(data.generated_at);
  const [list,progress]=await Promise.all([
    events(db).find({at:{$gte:new Date(+since-7*day),$lte:now}}).sort({at:1}).toArray(),
    db.collection('learn_progress').find({updated_at:{$gte:new Date(+since-7*day)}}).toArray()
  ]);
  if(progress.length){
    const jobs=await db.collection('track_jobs').find({_id:{$in:progress.map(p=>p.job_id)}},{projection:{title:1,instrument:1}}).toArray();
    const byId=new Map(jobs.map(j=>[String(j._id),j]));
    for(const d of progress)d.track=byId.get(String(d.job_id));
  }
  return summarize(data,list,progress);
}

function summarize(data,list,progress=[]){
  const since=+new Date(data.since),now=+new Date(data.generated_at);
  const won=new Map(),songs=new Set(),clicks=new Map();
  let completions=0,micWins=0;
  const included=new Set(data.users.map(u=>u.id)),rows=new Map(),plays=new Map(),refs=new Map(),members=new Map();
  const inside=at=>+new Date(at)>=since&&+new Date(at)<=now;
  function row(id){
    if(!rows.has(id))rows.set(id,{id,counts:{},history:[],sessions:new Set(),songs:new Set(),legacy:0});
    return rows.get(id);
  }
  function clickAt(id,at){
    if(!clicks.has(id))clicks.set(id,[]);
    clicks.get(id).push(+new Date(at));
  }
  function add(id,e){
    const r=row(id);
    r.counts[e.event]=(r.counts[e.event]||0)+1;
    if(e.event==='unlock')clickAt(id,e.at);
    if(e.event==='direct'&&e.playedBefore)r.counts.directPlayed=(r.counts.directPlayed||0)+1;
    if(e.event==='won'||e.event==='legacy'){
      songs.add(String(e.job));completions++;if(e.mic)micWins++;
    }
    if(e.session)r.sessions.add(e.session);
    if(e.job)r.songs.add(String(e.job));
    const {at,event,title,instrument,level,mic,plan,period,amount,delay,playedBefore}=e;
    r.history.push({at,event,title,instrument,level,mic,plan,period,amount,delay,playedBefore});
  }
  function play(id,at){
    if(!plays.has(id))plays.set(id,[]);
    plays.get(id).push(+new Date(at));
  }
  for(const e of list){
    if(!included.has(e.user))continue;
    if(e.event==='won'){
      const key=[e.user,e.job,e.level,e.version].join(':');
      if(!won.has(key))won.set(key,[]);
      won.get(key).push(+e.at);
    }
    if(e.event==='checkout'){
      refs.set(e._id,e);
      if(e.membership)members.set(e.membership,e);
    }
    if(['train','challenge','won','failed'].includes(e.event))play(e.user,e.at);
    if(inside(e.at))add(e.user,e);
    else if(e.event==='unlock')clickAt(e.user,e.at);
  }
  // Old progress provides first completions, but no timestamp per unlock click.
  for(const d of progress){
    const id=String(d.user_id);
    if(!included.has(id))continue;
    for(const [level,l] of Object.entries(d.levels||{})){
      if(!l.completed_at)continue;
      play(id,l.completed_at);
      if(!inside(l.completed_at))continue;
      if(won.get([id,d.job_id,level,d.version].join(':'))?.some(t=>Math.abs(t- +l.completed_at)<60000))continue;
      add(id,{event:'legacy',at:l.completed_at,level:+level,job:d.job_id,mic:l.mic,title:d.track?.title,instrument:d.track?.instrument});
    }
    if(d.unlock_clicks===1&&+d.created_at===+d.updated_at&&!inside(d.updated_at))clickAt(id,d.created_at);
    if(d.unlock_clicks&&inside(d.updated_at)){
      if(d.unlock_clicks===1&&+d.created_at===+d.updated_at)add(id,{event:'unlock',at:d.created_at,job:d.job_id,title:d.track?.title,instrument:d.track?.instrument});
      else row(id).legacy+=d.unlock_clicks;
    }
  }
  let revenue=0,unknown=0;
  const purchases=[...data.sales.map(s=>({...s,tier:'song',membership_id:s.id})),...(data.plans?.rows||[])];
  for(const s of purchases){
    const id=s.user_id,at=+new Date(s.paid_at);
    if(!included.has(id)||!inside(at)||s.renewal)continue;
    const c=refs.get(s.learn_ref)||members.get(s.membership_id);
    const direct=!s.estimated&&c&&c.user===id&&c.plan===s.tier&&+c.at<=at&&at- +c.at<=7*day;
    const after=plays.get(id)?.some(t=>t<at&&at-t<=7*day);
    const click=clicks.get(id)?.filter(t=>t<at&&at-t<=7*day).sort((a,b)=>b-a)[0];
    const delay=click==null?null:Math.round((at-click)/1000);
    const playedBefore=direct&&!!plays.get(id)?.some(t=>t<+c.at&&at-t<=7*day);
    const event=direct?'direct':after?(s.estimated?'activation':'after'):(s.estimated?'noPlayActivation':'noPlay');
    if(direct){if(s.amount==null)unknown++;else revenue+=s.amount;}
    if(!direct&&!s.estimated&&delay!=null){
      const r=row(id);r.counts.afterClick=(r.counts.afterClick||0)+1;
    }
    add(id,{event,at:s.paid_at,plan:s.tier,period:s.period,amount:s.amount,delay,
      ...(direct?{playedBefore,title:c.title,job:c.job}:{})});
  }
  const people=Array.from(rows.values(),r=>{
    r.history.sort((a,b)=>new Date(b.at)-new Date(a.at));
    return {...r,sessions:r.sessions.size,songs:r.songs.size,history:r.history.slice(0,100),total:r.history.length};
  }).sort((a,b)=>new Date(b.history[0]?.at||0)-new Date(a.history[0]?.at||0));
  return {people,songs:songs.size,micWins,completions,revenue:Math.round(revenue*100)/100,unknown,whopUnavailable:!!data.plans?.unavailable};
}
module.exports={validSession,allowed,record,withOrigin,link,report,summarize};
