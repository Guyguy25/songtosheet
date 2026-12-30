'use strict';
const seconds=(a,b)=>{
  const ms=a&&b?new Date(b)-new Date(a):NaN;
  return Number.isFinite(ms)&&ms>=0?ms/1000:null;
};
const round=x=>Math.round(x*10)/10;
const mean=a=>a.length?round(a.reduce((s,n)=>s+n,0)/a.length):null;

function describe(j,now){
  if(j.cached_from)return null;
  const queued=j.queued_at||j.created_at;
  const expired=j.active&&((j.status==='queued'&&seconds(queued,now)>=300)||
    (j.status==='processing'&&(j.processing_deadline||j.lease_until)<=now));
  const failed=j.status==='failed'||!!expired;
  const retry=!!j.retries;
  const error=j.error_message||'';
  const cause=!failed?'':expired?'Délai dépassé':/privée|indisponible\. Vérifie/i.test(error)?'Vidéo indisponible':
    /youtube/i.test(error)?'Audio YouTube':/délai|minutes/i.test(error)?'Délai dépassé':
    /note exploitable/i.test(error)?'Notes insuffisantes':'Autre échec';
  const wait=seconds(j.created_at,j.first_claimed_at||(!retry&&j.claimed_at));
  const stages=j.stage_at||{};
  const start=[stages.decode,stages.isolate,stages.detect,stages.arrange,stages.judge]
    .filter(Boolean).sort((a,b)=>new Date(a)-new Date(b))[0];
  const attempts=Array.isArray(j.audio_attempts)?[...j.audio_attempts]:[];
  if(j.audio_checkpoint){
    attempts.push({...j.audio_checkpoint,number:(j.retries||0)+1,ms:null,ok:null,
      failure:failed?'timeout':null});
  }
  return {after:(j.pipeline_version??j.queue_version)===2,failed,retry,cause,
    done:j.status==='completed',total:seconds(j.created_at,j.finished_at),
    speedGroup:j.youtube_id&&j.preview_limit===30&&(j.parallel_preview||j.pipeline_version===2||j.queue_version===2)
      ?(j.instrument==='guitare'?'Guitare':j.instrument==='piano'?'Piano':'Autre'):null,
    revision:j.parallel_preview?(j.preview_revision||3):2,
    attempts,expired:!!expired,
    parallel:j.parallel_preview===true,route:j.audio_stats?.route||null,fullFallback:!!j.audio_stats?.full,
    cpu:Number.isFinite(j.audio_stats?.cpu_ms)&&j.audio_stats.route!=='reuse'?j.audio_stats.cpu_ms/1000:null,
    handoff:Number.isFinite(j.audio_stats?.handoff_ms)?j.audio_stats.handoff_ms/1000:null,
    retryTime:retry?seconds(j.first_claimed_at,j.claimed_at):0,
    wait,prep:seconds(j.claimed_at,start),compute:seconds(start,j.finished_at),
    fetch:Number.isFinite(j.fetch_ms)?j.fetch_ms/1000:null,
    engine:j.engine||'Non identifié',stage:j.stage||'',source:j.youtube_id?'YouTube':j.source_kind==='link'?'Lien audio':'Fichier',
    group:(j.instrument==='guitare'?'Guitare':j.instrument==='piano'?'Piano':'Autre')+
      (j.preview_limit?' · aperçu':' · entier')};
}

function summarize(rows){
  const done=rows.filter(x=>x.done),failed=rows.filter(x=>x.failed);
  const values=k=>done.map(x=>x[k]).filter(Number.isFinite);
  const times=values('total').sort((a,b)=>a-b);
  const n=times.length,m=Math.floor(n/2),closed=done.length+failed.length;
  const causes={};
  for(const x of failed)causes[x.cause]=(causes[x.cause]||0)+1;
  return {closed,n,failed:failed.length,causes,active:rows.length-closed,
    retries:rows.filter(x=>x.retry).length,slow:times.filter(t=>t>=60).length,
    avg:mean(times),median:n?round((times[m]+times[Math.floor((n-1)/2)])/2):null,
    p90:n?round(times[Math.ceil(n*.9)-1]):null,
    wait:mean(values('wait')),prep:mean(values('prep')),compute:mean(values('compute')),fetch:mean(values('fetch'))};
}

function performanceReport(rows,key='group'){
  const all=rows.filter(Boolean);
  return [...new Set(all.map(x=>x[key]))].sort().map(group=>{
    const jobs=all.filter(x=>x[key]===group);
    const before=summarize(jobs.filter(x=>!x.after)),after=summarize(jobs.filter(x=>x.after));
    return {group,before,after,change:before.avg>0&&after.avg!=null?round(100*(after.avg/before.avg-1)):null};
  });
}
function previewSpeed(rows){
  const eligible=rows.filter(x=>x?.speedGroup);
  function cohort(subset){
    const summary=summarize(subset);
    const successes=subset.filter(x=>x.done&&Number.isFinite(x.total));
    const measured=successes.filter(x=>x.route);
    const closed=subset.filter(x=>x.failed||x.done);
    const causes={};
    for(const x of closed.filter(x=>x.failed)){
      const reason=x.expired?'timeout':x.attempts.at(-1)?.failure||'unknown';
      causes[reason]=(causes[reason]||0)+1;
    }
    const methods={};
    for(const job of closed)for(const attempt of job.attempts)for(const step of attempt.steps){
      if(step.error==='cancelled')continue;
      const item=methods[step.method]??={total:0,ok:0,times:[]};
      item.total++;
      if(!step.error)item.ok++;
      if(Number.isFinite(step.ms))item.times.push(step.ms/1000);
    }
    const breakdown=Object.entries(methods).map(([method,v])=>({method,total:v.total,ok:v.ok,avg:mean(v.times)}));
    const ratio=n=>closed.length?round(100*n/closed.length):null;
    const under30=successes.filter(x=>x.total<30).length;
    return {...summary,under30,delivered30:ratio(under30),breakdown,errors:causes,delivered:ratio(summary.n-summary.slow),
      failureRate:ratio(summary.failed),retryRate:ratio(closed.filter(x=>x.retry).length),
      recovered:closed.filter(x=>x.retry&&x.done).length,
      retryClosed:closed.filter(x=>x.retry).length,
      traced:closed.filter(x=>x.attempts.length).length,
      fast:summary.n-summary.slow,
      fastRate:summary.n?round(100*(summary.n-summary.slow)/summary.n):null,
      retryTime:mean(successes.map(x=>x.retryTime).filter(Number.isFinite)),
      cpu:mean(successes.map(x=>x.cpu).filter(Number.isFinite)),
      measured:measured.length,parallel:measured.filter(x=>x.route==='parallel').length,
      reused:measured.filter(x=>x.route==='reuse').length,
      full:measured.filter(x=>x.fullFallback).length,
      fallback:measured.filter(x=>['timeout','fallback','unavailable'].includes(x.route)).length};
  }
  return [...new Set(eligible.map(x=>x.speedGroup))].sort().map(group=>{
    const same=eligible.filter(x=>x.speedGroup===group);
    const version=same.reduce((latest,x)=>Math.max(latest,x.revision||2),3);
    const current=version>=4;
    const before=cohort(same.filter(x=>x.revision===version-1));
    const after=cohort(same.filter(x=>x.revision===version));
    const diff=before.avg>0&&after.avg!=null?round(after.avg-before.avg):null;
    return {group,current,version,before,after,diff,change:diff==null?null:round(100*diff/before.avg)};
  });
}
module.exports={describe,performanceReport,previewSpeed};
