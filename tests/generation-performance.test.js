'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {describe,performanceReport}=require('../lib/generation-performance');
const at=s=>new Date(100000+s*1000);
const job={instrument:'guitare',preview_limit:30,status:'completed',created_at:at(0),claimed_at:at(10),
  stage_at:{decode:at(30)},finished_at:at(60)};
test('compare like jobs without cache, failures or pending durations',()=>{
  const rows=[job,{...job,finished_at:at(100)},{...job,cached_from:'other'},
    {...job,pipeline_version:2,finished_at:at(40)},
    {...job,pipeline_version:2,status:'failed',error_message:'Audio YouTube'},
    {...job,pipeline_version:2,status:'processing'}, {...job,preview_limit:null}].map(j=>describe(j,at(120)));
  const report=performanceReport(rows);
  assert.equal(report.length,2);
  const {before,after,change}=report.find(x=>x.group.includes('aperçu'));
  assert.equal(before.n,2);
  assert.deepEqual([before.avg,before.median,before.p90,before.slow],[80,80,100,2]);
  assert.deepEqual([after.avg,after.wait,after.prep,after.compute,change],[40,10,20,10,-50]);
  assert.deepEqual([after.active,after.closed,after.failed,after.causes['Audio YouTube']],[1,2,1,1]);
});
test('retries preserve total time, never mislabel first attempt as queue',()=>{
  assert.equal(describe({...job,retries:1}).wait,null);
  assert.equal(describe({...job,retries:1,first_claimed_at:at(2)}).wait,2);
  assert.equal(describe({...job,status:'queued',active:true},at(301)).failed,true);
  assert.equal(describe({...job,finished_at:at(-1)}).total,null);
  assert.equal(performanceReport([describe(job)])[0].after.avg,null);
});
