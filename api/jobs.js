'use strict';
const {database}=require('../lib/mongodb');
const {authenticated,json}=require('../lib/session');
const {method,fail}=require('../lib/authorization');
const {serial,addGeneration}=require('../lib/generations');
const {serialTrack,JOB_FIELDS,PREVIEW_SECONDS}=require('../lib/track-jobs');
const {learnRoute}=require('../lib/learn');
const {previewLocked}=require('../lib/free-previews');
module.exports=async(req,res)=>{
  // /api/learn (mode Apprentissage) partage cette fonction : la limite Vercel est atteinte.
  if(req.query?.route==='learn')return learnRoute(req,res);
  if(req.method!=='GET'&&req.method!=='POST'){res.setHeader('Allow','GET, POST');return json(res,405,{detail:'Méthode non autorisée.'});}
  if(!method(req,res,req.method))return;
  try{
    const user=await authenticated(req);
    if(!user)return json(res,401,{detail:'Connecte-toi pour retrouver tes créations.'});
    const db=await database();
    if(req.method==='GET'){
      const query={user_id:user._id};
      const demos=db.collection('generations').find(query).sort({created_at:-1}).limit(100).toArray();
      const access=user.role==='admin'?{}:{$or:[{preview_limit:PREVIEW_SECONDS},{variant:{$exists:true}}]};
      const tracks=db.collection('track_jobs').find({...query,...access,status:{$ne:'uploading'}},
        {projection:JOB_FIELDS}).sort({created_at:-1}).limit(100).toArray();
      const [demoJobs,trackJobs]=await Promise.all([demos,tracks]);
      const lockedIds=trackJobs.filter(job=>previewLocked(user,job)).map(job=>job._id);
      const purchased=lockedIds.length?await db.collection('song_purchases').find({user_id:user._id,preview_id:{$in:lockedIds},active:true},{projection:{preview_id:1}}).toArray():[];
      const paidIds=new Set(purchased.map(row=>String(row.preview_id)));
      const jobs=[...demoJobs.map(serial),...trackJobs.map(job=>{
        const locked=previewLocked(user,job,paidIds.has(String(job._id)));
        return {...serialTrack(job),preview_locked:locked,...(locked?{downloads:[]}:{})};
      })].sort((a,b)=>b.created_at-a.created_at);
      return json(res,200,{jobs:jobs.slice(0,100)});
    }
    const generation=req.body?.generation||req.body;
    if(generation?.completed!==true)return json(res,400,{detail:'Seules les créations de démonstration terminées peuvent être enregistrées.'});
    let job;
    try{job=await addGeneration(db,String(user._id),generation);}
    catch(e){if(e.message?.includes('Choisis')||e.message?.includes('titre')||e.message?.includes('durée')||e.message?.includes('Session'))return json(res,400,{detail:e.message});throw e;}
    return json(res,201,{job});
  }catch(e){return fail(res,e);}
};
