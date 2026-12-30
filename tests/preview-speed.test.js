'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {describe,previewSpeed}=require('../lib/generation-performance');
test('V5 compares to V4, counts failed deliveries and excludes cache from the 30s target',()=>{
  const row=(revision,seconds,extra={})=>describe({...base,parallel_preview:true,preview_revision:revision,finished_at:at(seconds),...extra});
  const [{version,before,after}]=previewSpeed([row(3,10),row(4,45),row(5,29.9),row(5,30),
    row(5,15,{status:'failed'}),row(5,1,{cached_from:'old'})]);
  assert.deepEqual([version,before.n,before.avg,after.closed,after.under30,after.delivered30],
    [5,1,45,3,1,33.3]);
});
const at=s=>new Date(100000+s*1000);
const base={youtube_id:'abcdefghijk',instrument:'guitare',preview_limit:30,queue_version:2,status:'completed',created_at:at(0),claimed_at:at(10),stage_at:{decode:at(30)},finished_at:at(60)};
test('matched preview populations, strict minute, retries, failures and warm cache',()=>{
  const next={...base,parallel_preview:true,finished_at:at(40),first_claimed_at:at(4),retries:1,
    audio_stats:{route:'parallel',cpu_ms:19000,handoff_ms:1000}};
  const rows=[base,next,{...next,status:'failed'},{...next,status:'queued',active:true},
    {...next,cached_from:'old'}, {...next,youtube_id:null},{...base,instrument:'piano'},
    {...next,preview_limit:null},{...base,queue_version:1}].map(j=>describe(j,at(121)));
  const groups=previewSpeed(rows);
  assert.equal(groups.length,2);
  const {before,after,diff,change}=groups[0];
  assert.deepEqual([before.n,before.fastRate,after.n,after.fastRate,diff,change],[1,0,1,100,-20,-33.3]);
  assert.deepEqual([after.cpu,after.retryTime,after.parallel,after.failed,after.active],[19,6,1,1,1]);
  assert.equal(groups[1].diff,null);
});
test('authenticated wake sends only supplied preview metadata outside warmup',async()=>{
  const {wakeEngine}=require('../lib/engine-wake');
  process.env.ENGINE_WAKE_URL='https://example.test';
  const headers=[];
  global.fetch=async(_,opts)=>{headers.push(opts.headers);return {status:200}};
  await wakeEngine(1000,false,{id:'abc'});
  await wakeEngine(1000,true,{id:'abc'});
  assert.equal(headers[0]['x-preview-job'],'{"id":"abc"}');
  assert.equal(headers[1]['x-preview-job'],undefined);
});
test('admin renders an actual comparison even if one cohort is empty',()=>{
  const html=require('fs').readFileSync(require('path').join(__dirname,'../admin.html'),'utf8');
  const code=html.slice(html.indexOf('  function speedComparison'),html.indexOf('  function performanceTable'));
  const render=new Function('data','latency','pct','esc',code+';return speedComparison()');
  const data={preview_speed:previewSpeed([describe(base,at(90))])};
  assert.match(render(data,String,String,String),/Comparaison en attente/);
  data.preview_speed=previewSpeed([base,{...base,parallel_preview:true,finished_at:at(46)}].map(j=>describe(j,at(90))));
  assert.match(render(data,String,String,String),/14 de moins/);
});
