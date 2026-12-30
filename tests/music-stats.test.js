'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {musicStats}=require('../lib/music-stats');
const job=(title,extra={})=>({title,user_id:'a',status:'completed',...extra});

test('counts successful requests, including cache, without counting unlocks or guests as accounts',()=>{
  const a=job('Queen - One (Official Video)');
  const m=musicStats([a,job('QUEEN – one',{cached_from:'x'}),job('One',{youtube_channel:'Queen - Topic',user_id:'b'}),
    {...a,guest_expires_at:new Date()}, {...a,status:'failed'}, {...a,variant:'full'}, {...a,parent_id:'x'},job('Vidéo YouTube')]);
  assert.deepEqual([m.total,m.named,m.attributed,m.shared],[5,4,4,1]);
  assert.deepEqual(m.songs,[{label:'One',artist:'Queen',accounts:2,count:4,guests:1}]);
  assert.equal(m.artists[0].accounts,2);
});
test('separates namesakes, preserves live versions and avoids treating arbitrary channels as artists',()=>{
  const m=musicStats([job('One - Queen',{youtube_channel:'Queen'}),job('Queen - One (Live)'),job('U2 - One'),
    job('One',{youtube_channel:'Uploader',youtube_id:'x'}),job('One',{youtube_id:'y'})]);
  assert.equal(m.songs.length,5);
  assert.equal(m.artists.length,2);
  assert.equal(m.artists[0].count,2);
  assert.equal(m.shared,0);
});
test('top ten and empty period',()=>{
  assert.equal(musicStats([]).songs.length,0);
  assert.equal(musicStats(Array.from({length:15},(_,i)=>job('Track '+i))).songs.length,10);
});
