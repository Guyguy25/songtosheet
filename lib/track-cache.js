'use strict';
/**
 * Songs already generated are reused: the same YouTube video, instrument, settings and
 * version give the same result, so a new job copies a finished one instead of waking the
 * engine. CACHE_VERSION invalidates every older result when the engine changes notably.
 */
const CACHE_VERSION='v1';

// Fields copied from an existing transcription. Never inherit account data, ratings or timings.
const RESULT_FIELDS=new Set(['duration','note_count','downloads','exports','diagnostic','resolved_capo',
  'engine','solo_engine','preview_duration','effective_excerpt','auto_recommendation',
  'piano_primary','piano_recommendation','pdf_error']);

function cacheKey(job){
  if(!job?.youtube_id)return null;
  if(job.smart_intro){
    if(job.preview_limit!==30||job.excerpt?.start_ms!==0||job.excerpt?.end_ms!==30000)return null;
    // Keep auto-shifted previews separate from historical 0–30 clips.
    return ['smart2',job.youtube_id,job.instrument,job.format,job.source_content,job.guitar_goal,
      job.capo??0,!!job.isolated,!!job.guitar_compare,!!job.guitar_vocals,!!job.piano_vocals].join('|');
  }
  // A chosen excerpt is its own result; the default first 30 s is the plain preview.
  if(job.excerpt&&(job.excerpt.start_ms!==0||job.excerpt.end_ms!==30000))return null;
  const kind=job.preview_limit?`preview${job.preview_limit}`:`full:${job.variant||'default'}`;
  return [CACHE_VERSION,job.youtube_id,job.instrument,job.format||'partition',job.source_content||'',
    // For a whole song the version alone picks the pipeline: the guitar goal no longer matters.
    job.preview_limit?job.guitar_goal||'':'',job.capo==='auto'?'auto':job.capo||0,kind].join('|');
}

/** Copies a finished job with the same cache key into `job`. Returns true when it did. */
async function reuseCached(db,job,now=new Date()){
  if(!job?.cache_key)return false;
  const jobs=db.collection('track_jobs');
  const [source]=await jobs.find({cache_key:job.cache_key,status:'completed'}).sort({finished_at:-1}).limit(1).toArray();
  if(!source||source._id.equals(job._id)||!source.exports)return false;
  const copied=Object.fromEntries(Object.entries(source).filter(([key])=>RESULT_FIELDS.has(key)));
  const result=await jobs.updateOne({_id:job._id,status:job.status},
    {$set:{...copied,status:'completed',active:false,finished_at:now,cached_from:source._id},
      $unset:{lease:'',lease_until:'',audio_url:''}});
  if(!result.modifiedCount)return false;
  Object.assign(job,copied,{status:'completed',active:false,finished_at:now,cached_from:source._id});
  return true;
}

module.exports={CACHE_VERSION,cacheKey,reuseCached};
