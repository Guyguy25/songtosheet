'use strict';
/**
 * "Générer la suite": the whole song for one version of a preview, for a paying account.
 * The plan and the Starter daily allowance are checked on the server; generating the same
 * version of the same preview again never costs a second song.
 */
const {ObjectId}=require('mongodb');
const {PIANO_VARIANTS,PREVIEW_SECONDS,CHUNK_BYTES,pianoComparison}=require('./track-jobs');
const {candidates}=require('./guitar-comparison');
const {reserveFullSong,releaseFullSong}=require('./billing-store');
const {claimSong,claimStrandedSong}=require('./song-purchase');
const {cacheKey,reuseCached}=require('./track-cache');
const {youtubeTooLong,TOO_LONG_MESSAGE}=require('./audio-limit');

const RETENTION_MS=2*60*60*1000;
const GONE_MESSAGE='Le fichier audio de cet aperçu n’est plus disponible. Importe-le à nouveau : si tu as déjà payé ce morceau, la suite du nouvel aperçu sera débloquée sans repayer.';

/**
 * Where the whole song takes its audio from: the YouTube video, the link of the preview, or the
 * file imported for the preview (kept for a while after it, see api/track.js). Null when gone.
 */
async function sourceOf(db,preview){
  if(preview.youtube_id)return {youtube_id:preview.youtube_id,source_kind:'link'};
  if(typeof preview.source_url==='string'&&preview.source_url)return {audio_url:preview.source_url,source_kind:'link'};
  if(!Number.isInteger(preview.size)||preview.size<=0||typeof preview.extension!=='string')return null;
  const count=Math.ceil(preview.size/CHUNK_BYTES);
  const stored=await db.collection('track_audio').countDocuments({job_id:preview._id,expires_at:{$gt:new Date()}});
  return stored>=count?{extension:preview.extension,size:preview.size,source_kind:'file',chunks:count}:null;
}

/** Copies the preview's imported file to the whole-song job, before it is queued. */
async function copyAudio(db,preview,jobId,count,expires_at){
  const chunks=db.collection('track_audio');
  for(let index=0;index<count;index++){
    const chunk=await chunks.findOne({_id:`${preview._id}:${index}`});
    if(!chunk)throw Object.assign(new Error('audio gone'),{audioGone:true});
    await chunks.updateOne({_id:`${jobId}:${index}`},{$set:{job_id:jobId,data:chunk.data,expires_at}},{upsert:true});
  }
}

function versionsOf(job){
  if(job.instrument==='piano'){
    const files=new Set(job.downloads||[]);
    const keys=Object.entries(PIANO_VARIANTS).filter(([,v])=>files.has(v.score)&&files.has(v.midi)).map(([key])=>key);
    return keys.length?keys:['default'];
  }
  const keys=job.instrument==='guitare'&&job.guitar_compare===true?candidates(job).map(({key})=>key):[];
  // Single-version results (bass, voice, a plain guitar transcription): the usual pipeline.
  return keys.length?keys:['default'];
}

async function createFullSong(db,user,{id,variant},now=new Date(),wake=async()=>{}){
  if(!user||user.guest)return {status:401,body:{detail:'Connecte-toi pour générer le morceau entier.',login:true}};
  if(typeof id!=='string'||!/^[a-f0-9]{24}$/i.test(id)||typeof variant!=='string'){
    return {status:400,body:{detail:'Version invalide.'}};
  }
  const jobs=db.collection('track_jobs');
  const preview=await jobs.findOne({_id:new ObjectId(id),user_id:user._id,status:'completed',preview_limit:PREVIEW_SECONDS});
  if(!preview)return {status:404,body:{detail:'Aperçu introuvable.'}};
  if(!versionsOf(preview).includes(variant))return {status:400,body:{detail:'Cette version n’existe pas pour ce morceau.'}};
  const existing=preview.full_jobs?.[variant];
  if(existing){
    const job=await jobs.findOne({_id:existing,user_id:user._id},{projection:{status:1}});
    if(job&&job.status!=='failed')return {status:200,body:{id:String(existing),existing:true}};
  }
  const source=await sourceOf(db,preview);
  if(!source)return {status:409,body:{detail:GONE_MESSAGE,reason:'audio_gone'}};
  if(source.youtube_id&&await youtubeTooLong(source.youtube_id))return {status:400,body:{detail:TOO_LONG_MESSAGE,reason:'too_long'}};
  const fullId=new ObjectId();
  let reserved=await reserveFullSong(db,user,{jobId:fullId,variant},now);
  // No plan (or Starter's song of the day used): a song bought once for this preview unlocks it.
  if(!reserved.ok){
    let song=await claimSong(db,user,preview._id,variant,now);
    // A song paid for an earlier preview whose file is gone: it moves to this re-imported one.
    if(!song.ok)song=await claimStrandedSong(db,user,preview._id,variant,now,stranded=>sourceOf(db,stranded).then(found=>!found));
    if(song.ok)reserved=song;
  }
  if(!reserved.ok){
    return {status:402,body:reserved.reason==='daily_limit'
      ?{detail:'Tu as déjà généré ton morceau complet avec Starter : le prochain est disponible 24 h après le précédent. Passe au Pro pour ne plus attendre.',reason:'daily_limit',upgrade:'pro',resets_at:reserved.resets_at||null}
      :{detail:'Débloque ce morceau ou choisis une offre pour générer le morceau entier.',reason:'subscription',upgrade:'plans'}};
  }
  const expires_at=new Date(now.getTime()+RETENTION_MS);
  try{
    const {chunks,...input}=source;
    if(chunks)await copyAudio(db,preview,fullId,chunks,expires_at);
    const doc={_id:fullId,user_id:user._id,title:preview.title,instrument:preview.instrument,
      format:preview.format||'partition',...input,source_name:preview.source_name||'',
      capo:preview.capo==='auto'?preview.resolved_capo||0:preview.capo||0,isolated:preview.isolated===true,
      source_content:preview.source_content??null,variant,parent_id:preview._id,status:'queued',active:true,
      // Isolated voice for the whole song, unless the audio was declared instrumental:
      // the engine keeps it only when a voice is actually heard.
      ...((preview.downloads||[]).includes('vocals')||preview.source_content!=='instrumental'?{full_vocals:true}:{}),
      queued_at:now,created_at:now,authorized_at:now,expires_at};
    doc.cache_key=cacheKey(doc);
    await jobs.insertOne(doc);
  }catch(error){
    if(reserved.release)await reserved.release();else await releaseFullSong(db,user,{jobId:fullId,variant});
    if(source.chunks)await db.collection('track_audio').deleteMany({job_id:fullId}).catch(()=>{});
    if(error.audioGone)return {status:409,body:{detail:GONE_MESSAGE,reason:'audio_gone'}};
    if(error.code===11000)return {status:409,body:{detail:'Une transcription est déjà en cours. Attends qu’elle se termine.'}};
    throw error;
  }
  await jobs.updateOne({_id:preview._id},{$set:{[`full_jobs.${variant}`]:fullId}});
  // Already generated for this video and version: copied at once, no engine run.
  const fresh=await jobs.findOne({_id:fullId});
  if(!await reuseCached(db,fresh||{},now))await wake();
  return {status:201,body:{id:String(fullId)}};
}

// The version the AI recommends for a finished preview, else the first one available.
function recommendedVariant(job){
  const versions=versionsOf(job);
  const pick=job.instrument==='piano'
    ?pianoComparison(job).piano_versions?.find(version=>version.recommended)?.key
    :job.auto_recommendation?.recommended;
  return versions.includes(pick)?pick:versions[0];
}

/**
 * The admin account makes content: no 30 s step, the whole song of the recommended
 * version is launched as soon as the preview is done. Returns the new job id, or null.
 */
async function autoFullSong(db,preview,now=new Date(),wake=async()=>{}){
  if(!preview||preview.variant||preview.preview_limit!==PREVIEW_SECONDS)return null;
  const owner=await db.collection('users').findOne({_id:preview.user_id});
  if(owner?.role!=='admin')return null;
  const done=await db.collection('track_jobs').findOne({_id:preview._id});
  const result=await createFullSong(db,owner,{id:String(preview._id),variant:recommendedVariant(done||preview)},now,wake);
  return result.status<300?result.body.id:null;
}

module.exports={createFullSong,autoFullSong,recommendedVariant,versionsOf,sourceOf,GONE_MESSAGE};
