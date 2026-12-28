'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {audioReport,retryFields,previewRequest}=require('../lib/audio-attempts');
const {describe,previewSpeed}=require('../lib/generation-performance');
const {requeue}=require('../lib/track-retry');
const base={instrument:'guitare',youtube_id:'abcdefghijk',parallel_preview:true,preview_limit:30,
  created_at:new Date(10000),claimed_at:new Date(12000),finished_at:new Date(60000),status:'completed'};
const fail={ok:false,audio_phase:'fetch',fetch_ms:5000,audio_stats:{route:'timeout'},
  audio_trace:[{method:'cpu',ms:2000,error:'network'},{method:'full',ms:3000,error:'auth',url:'secret'}]};
const fields=retryFields(base,audioReport(base,fail,new Date(18000)));
const retry={...base,...fields,preview_revision:4,retries:1,claimed_at:new Date(20000)};
const completed={...retry,...audioReport(retry,{ok:true,audio_phase:'transcribe',audio_stats:{route:'parallel'},
  audio_trace:[{method:'cpu',ms:1200}]},base.finished_at)};
test('first attempt is durable before retry and cannot include raw logs',async()=>{
  let update;
  const db={collection:()=>({updateOne:async(f,u)=>{update=u;return {modifiedCount:1}}})};
  assert.ok(await requeue(db,{},base,'error',new Date(),fields));
  assert.equal(update.$set.audio_attempts[0].failure,'auth');
  assert.equal(update.$set.audio_attempts[0].ms,6000);
  assert.ok(!JSON.stringify(update).includes('secret'));
  assert.ok(previewRequest(retry,'id').fresh_audio);
  assert.equal(previewRequest({...retry,fresh_audio:false},'id'),null);
  assert.equal(completed.audio_attempts.length,2);
  assert.ok(completed.audio_attempts[1].ok);
});
test('bad audio never reused and retry goes straight to full',()=>{
  const prep=retryFields(base,audioReport(base,{...fail,audio_phase:'prepare'},new Date(18000)));
  assert.ok(prep.force_full);
  assert.equal(previewRequest({...retry,...prep},'id'),null);
});
test('V4 includes failures, no older baseline pollution, no cache',()=>{
  const rows=[base,completed,{...base,parallel_preview:false},{...completed,cached_from:'other'},
    {...retry,status:'failed',retries:0}].map(j=>describe(j,new Date()));
  const [g]=previewSpeed(rows);
  assert.equal(g.before.n,1);
  assert.deepEqual([g.after.n,g.after.delivered,g.after.failureRate,g.after.recovered,g.after.errors.auth],[1,50,50,1,1]);
  const html=require('fs').readFileSync('admin.html','utf8');
  const code=html.slice(html.indexOf('  function speedComparison'),html.indexOf('  function performanceTable'));
  const render=new Function('data','latency','pct','esc','p',code+';return speedComparison()+attemptDetail(p)');
  const out=render({preview_speed:[g]},String,String,String,rows[1]);
  assert.match(out,/Après · V4/);
  assert.match(out,/Relance · Réussi/);
  assert.match(out,/Connexion demandée/);
});
test('expired worker retains the audio checkpoint, excluding cancelled downloads from failure totals',()=>{
  const x=describe({...base,preview_revision:4,active:true,status:'processing',processing_deadline:new Date(18000),
    audio_checkpoint:{steps:[{method:'cpu',error:'cancelled',ms:202},{method:'cpu',error:null,ms:200}]}},new Date(20000));
  assert.equal(x.attempts[0].failure,'timeout');
  assert.deepEqual(previewSpeed([x])[0].after.breakdown,[{method:'cpu',ok:1,total:1,avg:.2}]);
});
