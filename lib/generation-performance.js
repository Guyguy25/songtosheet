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
  return {after:(j.pipeline_version??j.queue_version)===2,failed,retry,cause,
    done:j.status==='completed',total:seconds(j.created_at,j.finished_at),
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
module.exports={describe,performanceReport};
