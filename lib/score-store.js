'use strict';
const {createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const {AwsClient}=require('aws4fetch');
const {FORMATS,APPROVED_SOLO_ENGINE}=require('./track-jobs');
const hash=data=>createHash('sha256').update(data).digest('hex');
const fields=['duration','note_count','downloads','diagnostic','resolved_capo','engine','solo_engine',
  'preview_duration','effective_excerpt','auto_recommendation','piano_primary','piano_recommendation','pdf_error'];
const catalog=db=>db.collection('score_catalog');
function identity(j){
  if(!/^[\w-]{11}$/.test(j?.youtube_id||'')||(!j.variant&&!j.preview_limit))return null;
  // Do not share titles embedded in XML, MIDI or PDF unless they match.
  return 'score6-'+hash(JSON.stringify([j.youtube_id,j.instrument,j.format||'partition',j.source_content||null,
    !!j.isolated,j.capo??0,j.score_title||j.title||'',j.preview_limit?[
      j.preview_limit,j.excerpt?.start_ms??0,j.excerpt?.end_ms??30000,!!j.smart_intro,
      j.guitar_goal||null,!!j.guitar_compare,!!j.guitar_judge,!!j.guitar_vocals,!!j.piano_vocals
    ]:[j.variant,!!j.full_vocals,!!j.flexible_variant]]));
}
function bucket(env=process.env){
  const {SCORES_R2_ACCOUNT:account,SCORES_R2_ACCESS_KEY:accessKeyId,SCORES_R2_SECRET_KEY:secretAccessKey}=env;
  if(!accessKeyId||!secretAccessKey||!/^[a-f0-9]{32}$/.test(account||''))return null;
  const client=new AwsClient({accessKeyId,secretAccessKey,region:'auto',service:'s3',retries:0});
  return async(digest,body)=>{
    if(!/^[a-f0-9]{64}$/.test(digest))throw Error('Invalid score id');
    const url='https://'+account+'.r2.cloudflarestorage.com/tablurio-scores/v1/'+digest+'.json.gz';
    const response=await client.fetch(url,{method:body?'PUT':'GET',body,redirect:'error',
      headers:body?{'Content-Type':'application/gzip'}:{},signal:AbortSignal.timeout(body?6000:3500)});
    if(!response.ok)throw Error('R2 HTTP '+response.status);
    if(!body)return Buffer.from(await response.arrayBuffer());
  };
}
function unpack(rec,blob){
  if(hash(blob)!==rec.digest)throw Error('Score checksum mismatch');
  return JSON.parse(gunzipSync(blob,{maxOutputLength:5000000}));
}
// A single player can request several formats at once. Cache only verified
// public score bundles, after authorization, never account or request data.
function sharedReads(limit=4,ttl=20000){
  const recent=new Map();
  return async(rec,io)=>{
    const found=recent.get(rec.digest);
    if(found?.until>Date.now())return found.promise;
    const promise=Promise.resolve().then(()=>io(rec.digest)).then(blob=>unpack(rec,blob));
    recent.delete(rec.digest);
    recent.set(rec.digest,{promise,until:Date.now()+ttl});
    if(recent.size>limit)recent.delete(recent.keys().next().value);
    try{return await promise;}
    catch(e){
      if(recent.get(rec.digest)?.promise===promise)recent.delete(rec.digest);
      throw e;
    }
  };
}
const bundled=sharedReads();
async function read(rec,io=bucket()){
  if(rec.storage==='r2'){
    if(!io)throw Error('R2 unavailable');
    return bundled(rec,io);
  }
  return unpack(rec,Buffer.isBuffer(rec.payload)?rec.payload:Buffer.from(rec.payload.buffer));
}
function usable(j){
  const e=j.exports;
  return !!(e?.musicxml&&e.mid&&j.downloads?.length&&j.downloads.every(k=>Object.hasOwn(FORMATS,k)&&e[k])
    &&(j.preview_limit||e.pdf));
}
async function archive(db,j,io=bucket()){
  const key=identity(j);
  if(!key||!usable(j)||!j.share_score||j.status!=='completed')return null;
  const meta=Object.fromEntries(fields.filter(k=>j[k]!==undefined).map(k=>[k,j[k]]));
  const raw=Buffer.from(JSON.stringify(j.exports));
  const payload=gzipSync(raw,{level:4});
  const digest=hash(payload);
  const rec={_id:key,video:j.youtube_id,preview:!!j.preview_limit,created_at:new Date(),
    meta,digest,raw_bytes:raw.length,stored_bytes:payload.length,storage:'mongo'};
  if(io){
    try{
      await io(digest,payload);
      unpack(rec,await io(digest));
      rec.storage='r2';
    }catch(e){console.warn('R2 write fallback',e.name);}
  }
  if(rec.storage==='mongo')rec.payload=payload;
  try{await catalog(db).updateOne({_id:key},{$setOnInsert:rec},{upsert:true});}
  catch(e){if(e.code!==11000)throw e;}
  const saved=await catalog(db).findOne({_id:key});
  if(!saved)return null;
  if(saved.storage!=='r2'||saved.digest!==digest||rec.storage!=='r2')await read(saved,io);
  return saved;
}
async function persist(db,id,io=bucket()){
  const jobs=db.collection('track_jobs');
  const job=await jobs.findOne({_id:id,status:'completed',share_score:true});
  if(!job||!job.exports)return;
  const saved=await archive(db,job,io);
  if(!saved||saved.digest!==hash(gzipSync(Buffer.from(JSON.stringify(job.exports)),{level:4})))return;
  // A verified, immutable record replaces only a newly produced inline export.
  await jobs.updateOne({_id:id,status:'completed',share_score:true,score_ref:{$exists:false}},
    {$set:{score_ref:saved._id,score_bytes:saved.stored_bytes,score_storage:saved.storage},$unset:{exports:''}});
}
async function hydrate(db,job,io=bucket()){
  if(!job?.score_ref||job.exports)return job;
  const rec=await catalog(db).findOne({_id:job.score_ref});
  if(!rec)throw Error('Score unavailable');
  job.exports=await read(rec,io);
  return job;
}
// Keep existing score6 addresses. The comparison worker runs all arrangements
// together, but a failed branch may leave only some playable versions.
const goalFiles={
  original:['tab','tabmid'],solo:['solotab','solomid'],
  chords:['heldtab','heldmid','rhythmtab','rhythmmid']
};
function previewMatches(doc,key){
  const keys=new Map([[key,false]]);
  if(doc.instrument==='guitare'&&doc.preview_limit===30&&doc.guitar_compare===true&&
     Object.hasOwn(goalFiles,doc.guitar_goal)){
    for(const smart_intro of doc.smart_intro?[true]:[false,true]){
      // An automatic preview can satisfy a manual 0-30 request only if
      // detection did not shift it. Manual audio cannot prove the converse.
      if(smart_intro&&!doc.smart_intro&&
        ((doc.excerpt?.start_ms??0)!==0||(doc.excerpt?.end_ms??30000)!==30000))continue;
      for(const guitar_goal of Object.keys(goalFiles)){
        keys.set(identity({...doc,guitar_goal,smart_intro}),smart_intro&&!doc.smart_intro);
      }
    }
  }
  return keys;
}
async function lookup(db,doc,io=bucket()){
  if(!doc.share_score||!identity(doc)||process.env.SCORE_CACHE_READ==='0')return false;
  const start=Date.now(),key=identity(doc);
  try{
    const keys=previewMatches(doc,key);
    const compatible=(id,meta)=>keys.has(id)&&(id===key||
      (!(keys.get(id)&&meta.effective_excerpt)&&
       (doc.guitar_goal!=='solo'||meta.solo_engine===APPROVED_SOLO_ENGINE)&&
       goalFiles[doc.guitar_goal].every(file=>meta.downloads?.includes(file))));
    let rec;
    if(keys.size===1)rec=await catalog(db).findOne({_id:key});
    else{
      const rows=await catalog(db).find({_id:{$in:[...keys.keys()]}}).limit(keys.size).toArray();
      rec=rows.find(row=>row._id===key)||rows.find(row=>compatible(row._id,row.meta));
    }
    if(!rec){
      const filter={youtube_id:doc.youtube_id,status:'completed',instrument:doc.instrument,
        ...(doc.preview_limit?{preview_limit:doc.preview_limit}:{variant:doc.variant}),
        exports:{$exists:true},cached_from:{$exists:false}};
      const matches=db.collection('track_jobs').find(filter,{projection:{exports:0},maxTimeMS:600}).limit(100);
      const old=(await matches.toArray()).find(x=>compatible(identity(x),x));
      if(!old)return false;
      const source=await db.collection('track_jobs').findOne({_id:old._id,status:'completed'});
      if(!source||!compatible(identity(source),source))return false;
      rec=await archive(db,{...source,share_score:true},io);
    }
    if(!rec||!compatible(rec._id,rec.meta)||!usable({...rec.meta,preview_limit:doc.preview_limit,exports:await read(rec,io)}))return false;
    Object.assign(doc,rec.meta,{score_ref:rec._id,score_storage:rec.storage,score_bytes:rec.stored_bytes,cached_from:rec._id,
      cache_ms:Date.now()-start,status:'completed',active:false,finished_at:new Date()});
    return true;
  }catch(e){console.warn('score lookup fallback',e.name);return false;}
}
async function mayReuse(db,video){
  if(!/^[\w-]{11}$/.test(video||'')||process.env.SCORE_CACHE_READ==='0')return false;
  const opt={projection:{_id:1},maxTimeMS:400};
  return !!(await catalog(db).findOne({video,preview:true},opt)||
    await db.collection('track_jobs').findOne({youtube_id:video,status:'completed',preview_limit:30},opt));
}
module.exports={identity,archive,lookup,persist,hydrate,mayReuse,bucket,read,sharedReads};
