'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {record,report}=require('../lib/social-demand');
const {parseForImport}=require('../assets/audio-source');

test('only blocked social links trigger platform-only events',()=>{
  const calls=[];
  global.window={tbTrack:(...args)=>calls.push(args)};
  try{
    for(const host of ['vm.tiktok.com','www.instagram.com','instagr.am'])
      assert.throws(()=>parseForImport('https://'+host+'/test'),/10 janvier/);
    parseForImport('https://youtu.be/n25grf-dbzE');
    parseForImport('https://tiktok.com.other.com');
    assert.deepEqual(calls,['TikTok','Instagram','Instagram'].map(platform=>['social_import_error',{platform}]));
  }finally{delete global.window;}
});

test('Deezer and Spotify links are counted once per link and never blocked',()=>{
  const calls=[];
  global.window={tbTrack:(...args)=>calls.push(args)};
  try{
    for(const link of ['https://www.deezer.com/track/1','https://www.deezer.com/track/1','https://link.deezer.com/s/abc',
      'https://open.spotify.com/track/1','https://soundcloud.com/a/b'])assert.ok(parseForImport(link));
    assert.deepEqual(calls,['Deezer','Deezer','Spotify'].map(platform=>['streaming_import',{platform}]));
  }finally{delete global.window;}
});

test('streaming and social reports stay separate, first try per person',async()=>{
  const events=[],db={collection:()=>({insertOne:e=>events.push(e),find:q=>events.filter(e=>e._id>=q._id.$gte&&e._id<q._id.$lt)})};
  const {collect}=require('../lib/analytics');
  const now=new Date('2027-01-02T12:00Z'),first=new Date('2027-01-02T10:00Z');
  const send=(visitor,step,platform,at,user)=>collect(db,{headers:{'user-agent':'Mozilla/5.0','x-vercel-ip-country':'FR'}},{visitor,step,platform},user,at);
  const a='a'.repeat(20),b='b'.repeat(20);
  assert.equal((await send(a,'streaming_import','Deezer',first)).status,204);
  await send(a,'streaming_import','Spotify',now);
  await send(b,'streaming_import','Spotify',now);
  await send(b,'streaming_import','Spotify',now,{_id:'x',role:'admin'});
  await send(b,'social_import_error','TikTok',now);
  const s=await report(db,30,now,'streaming');
  assert.deepEqual([s.unique,s.deezer,s.spotify,s.attempts],[2,1,2,3]);
  assert.deepEqual(s.first_at,[first.toISOString(),now.toISOString()]);
  assert.equal(s.daily.at(-1).day,'2026-12-31');
  const t=await report(db,30,now);
  assert.deepEqual([t.unique,t.tiktok,t.instagram,t.attempts],[1,1,0,1]);
});

test('unique visitors, retries, Paris midnight, countries, admin and rolling dates',async()=>{
  const events=[],db={collection:()=>({insertOne:e=>events.push(e),find:q=>events.filter(e=>e._id>=q._id.$gte&&e._id<q._id.$lt)})};

  let now=new Date('2026-12-30T01:00Z'),early=new Date('2026-12-29T22:59Z');
  let send=(v,p,c,t,u)=>record(db,{headers:{'x-vercel-ip-country':c}},v,p,u,t);
  for(let i=0;i<5;i++)await send('a','TikTok','FR',early);
  await send('a','Instagram','FR',early);
  await send('b','Instagram','BE',early);
  await send('a','TikTok','FR',now);
  await send('c','TikTok',null,now);
  await send('d','TikTok','FR',now,{role:'admin'});
  await send('d','Fake','FR',now);
  let d=await report(db,1,now);
  assert.deepEqual([d.unique,d.tiktok,d.instagram,d.attempts],[3,2,2,9]);
  assert.deepEqual(d.daily.map(x=>[x.day,x.unique,x.attempts]),[['2026-12-30',2,2],['2026-12-29',2,7]]);
  assert.equal(d.countries[0].unique,1);assert.equal(d.countries[0].attempts,7);
  assert.equal(d.daily[0].countries[1].country,'??');
  assert.equal((await report(db,1,new Date('2026-12-31T00:00Z'))).attempts,2);
});
