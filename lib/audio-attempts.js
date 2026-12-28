'use strict';
// Never persist downloader stdout, signed media URLs or credentials in the dashboard.
const methods=new Set(['cpu','section','short','full','transfer']);
const errors=new Set(['private','unavailable','auth','quota','forbidden','timeout','network','size','format','decode','download','system','metadata','cancelled']);
const routes=new Set(['parallel','local','reuse','fallback','timeout','unavailable']);
const ms=v=>Number.isSafeInteger(v)&&v>=0&&v<=600000?v:null;
function audioReport(job,body,now){
  if(!job.youtube_id)return {};
  const stats=body.audio_stats||{};
  const steps=(Array.isArray(body.audio_trace)?body.audio_trace:[]).slice(0,16)
    .filter(x=>methods.has(x?.method)).map(x=>({method:x.method,ms:ms(x.ms),
      error:x.error==null?null:errors.has(x.error)?x.error:'download'}));
  const phase=['fetch','prepare','transcribe'].includes(body.audio_phase)?body.audio_phase:'unknown';
  const failure=body.ok===true?null:phase==='prepare'?'prepare':phase==='transcribe'?'transcribe':
    steps.filter(x=>x.error&&x.error!=='cancelled').at(-1)?.error||'unknown';
  const route=routes.has(stats.route)?stats.route:null;
  const attempt={number:(job.retries||0)+1,ms:ms(now-job.claimed_at),fetch:ms(body.fetch_ms),
    route,phase,failure,steps,ok:body.ok===true,full:stats.full===true};
  return {audio_attempts:[...(job.audio_attempts||[]).slice(-1),attempt],
    ...(ms(body.fetch_ms)!=null?{fetch_ms:body.fetch_ms}:{}),
    ...(route?{audio_stats:{route,full:attempt.full,cpu_ms:ms(stats.cpu_ms),handoff_ms:ms(stats.handoff_ms)}}:{})};
}
function previewRequest(job,id){
  if(!job.parallel_preview||job.force_full||job.retries&&!job.fresh_audio)return null;
  return {id:String(id),youtube_id:job.youtube_id,excerpt:job.excerpt,smart_intro:!!job.smart_intro,
    fresh_audio:!!job.fresh_audio};
}
function retryFields(job,report){
  const phase=report.audio_attempts?.at(-1)?.phase;
  if(!job.parallel_preview||!['fetch','prepare'].includes(phase))return report;
  return {...report,fresh_audio:true,force_full:phase==='prepare'};
}
module.exports={audioReport,previewRequest,retryFields};
