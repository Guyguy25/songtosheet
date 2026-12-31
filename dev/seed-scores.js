'use strict';
// One-time migration. Only additive catalog writes, never change the source jobs.
const {database}=require('../lib/mongodb');
const {identity,archive,lookup,hydrate,bucket}=require('../lib/score-store');
const {gzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
async function run(){
 if(process.env.VERCEL_ENV!=='production')return;
 const io=bucket(),key=process.env.YOUTUBE_DATA_API_KEY;
 if(!io||!key)throw Error('missing configuration');
 const probe=gzipSync(JSON.stringify({version:1,test:'tablurio'}));
 const digest=createHash('sha256').update(probe).digest('hex');
 await io(digest,probe);
 const t=Date.now();
 if(!(await io(digest)).equals(probe))throw Error('R2 mismatch');
 console.log('Score check R2 PUT GET OK ms',Date.now()-t);
 const db=await database(),jobs=db.collection('track_jobs');
 const docs=await jobs.find({youtube_id:{$exists:true},status:'completed',exports:{$exists:true},cached_from:{$exists:false}},
 {projection:{exports:0,user_id:0,lease:0,audio_url:0}}).limit(3000).toArray(); docs.sort((a,b)=>b.created_at-a.created_at);
 const ids=[...new Set(docs.filter(identity).map(j=>j.youtube_id))],titles=new Map();
 for(let i=0;i<ids.length;i+=50){
  const res=await fetch('https://www.googleapis.com/youtube/v3/videos?part=status,snippet&fields=items(id,status(privacyStatus),snippet(title))&id='+ids.slice(i,i+50).join(',')+'&key='+encodeURIComponent(key),{signal:AbortSignal.timeout(6000)});
  if(!res.ok)throw Error('YouTube HTTP '+res.status);
  for(const item of (await res.json()).items||[])if(item.status?.privacyStatus==='public')titles.set(item.id,item.snippet.title.trim().slice(0,110));
 }
 const seen=new Set(),rows=docs.filter(j=>{
  if(!titles.get(j.youtube_id)||titles.get(j.youtube_id)!==(j.score_title||j.title)||!identity(j)||seen.has(identity(j)))return false;
  seen.add(identity(j));return true;
 });
 console.log('Score check eligible',docs.length,titles.size,rows.length);
 const stats={preview:[],full:[]};
 async function worker(){
  while(rows.length){
   const job=rows.shift(),group=job.preview_limit?'preview':'full';
   const source=await jobs.findOne({_id:job._id,status:'completed'},{projection:{exports:1}});
   if(!source?.exports)continue;
   const rec=await archive(db,{...job,exports:source.exports,share_score:true},io);
   if(!rec)continue;
   if(rec.storage!=='r2')throw Error('R2 fallback');
   const sample={size:rec.stored_bytes,raw:rec.raw_bytes};
   stats[group].push(sample);
   if(stats[group].length<=12){
    const other={...job,share_score:true,user_id:'simulation',status:'queued'};
    const start=Date.now();
    if(!await lookup(db,other,io))throw Error('lookup failed');
    sample.hit=Date.now()-start;
    await hydrate(db,other,io);
    if(JSON.stringify(other.exports)!==JSON.stringify(source.exports))throw Error('export mismatch');
    sample.total=Date.now()-start;
   }
  }
 }
 await Promise.all(Array.from({length:6},worker));
 for(const [group,list] of Object.entries(stats)){
  const avg=k=>Math.round(list.reduce((s,x)=>s+(x[k]||0),0)/list.filter(x=>x[k]!=null).length);
  console.log('Score check',group,JSON.stringify({count:list.length,bytes:avg('size'),raw:avg('raw'),samples:list.filter(x=>x.hit!=null).length,hit_ms:avg('hit'),with_export_ms:avg('total')}));
 }
}
run().then(()=>process.exit(0)).catch(e=>{console.error('Score check failed',e.name,e.code,e.codeName,/^(R2 |YouTube HTTP |missing configuration|lookup failed|export mismatch)/.test(e.message)?e.message:'');process.exit(1)});
