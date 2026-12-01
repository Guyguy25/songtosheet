const test=require('node:test');
const assert=require('node:assert');
const {serialTrack}=require('../lib/track-jobs');

test('a queued job tells how long it has waited for the engine',()=>{
  const created=new Date(Date.now()-70_000);
  const queued=serialTrack({_id:'a',status:'queued',created_at:created,queued_at:new Date(Date.now()-50_000)});
  assert.ok(queued.queued_seconds>=49&&queued.queued_seconds<=51);
  const running=serialTrack({_id:'b',status:'processing',created_at:created,processing_deadline:new Date(Date.now()+60_000)});
  assert.strictEqual(running.queued_seconds,undefined);
});
