'use strict';
const test=require('node:test');
const assert=require('node:assert');
const {engineStats}=require('../lib/engine-stats');

function fakeDb(jobs,ballots=[]){
  return {collection:name=>name==='track_jobs'?{find:()=>({sort:()=>({limit:()=>({toArray:async()=>jobs})})})}:
    {aggregate:()=>({toArray:async()=>ballots})}};
}
const at=(start,seconds)=>({processing_deadline:new Date(start+5*60*1000),finished_at:new Date(start+seconds*1000)});

test('counts generated, recommended and chosen versions per engine',async()=>{
  const piano=['pianoarrxml','pianoarrmid','pianoyourxml','pianoyourmid'];
  const jobs=[
    {instrument:'piano',preview_limit:30,downloads:piano,piano_recommendation:{recommended:'arrangement',scores:{arrangement:80,yourmt3:60}},piano_choice:'arrangement',...at(0,40)},
    {instrument:'piano',preview_limit:30,downloads:piano,piano_recommendation:{recommended:'yourmt3',scores:{arrangement:70,yourmt3:75}},piano_choice:'arrangement',...at(0,60)},
    {instrument:'guitare',downloads:['tab','tabmid','heldtab','heldmid'],auto_recommendation:{recommended:'held-v1'},guitar_choice:'original-v1',...at(0,90)},
  ];
  const stats=await engineStats(fakeDb(jobs,[{_id:'held-v1',count:4}]));
  const arrangement=stats.piano.versions[0];
  assert.strictEqual(arrangement.key,'arrangement');
  assert.deepStrictEqual([arrangement.generated,arrangement.recommended,arrangement.chosen,arrangement.chosen_rate],[2,1,2,100]);
  assert.strictEqual(arrangement.average_score,75);
  assert.strictEqual(stats.piano.average_seconds.preview,50);
  const held=stats.guitar.versions.find(row=>row.key==='held-v1');
  assert.deepStrictEqual([held.recommended,held.community_votes],[1,4]);
  assert.strictEqual(stats.guitar.versions[0].key,'original-v1');
});

test('piano scores are averaged on the latest judge version only',async()=>{
  const piano=['pianoarrxml','pianoarrmid','pianoyourxml','pianoyourmid'];
  const jobs=[
    {instrument:'piano',downloads:piano,piano_recommendation:{version:3,recommended:'yourmt3',scores:{arrangement:20,yourmt3:90}}},
    {instrument:'piano',downloads:piano,piano_recommendation:{version:4,recommended:'arrangement',scores:{arrangement:82,yourmt3:78}}},
  ];
  const stats=await engineStats(fakeDb(jobs));
  const score=key=>stats.piano.versions.find(row=>row.key===key).average_score;
  assert.deepStrictEqual([score('arrangement'),score('yourmt3'),stats.piano.score_version,stats.piano.scored],[82,78,4,1]);
  // Recommendations of every judge version still count.
  assert.strictEqual(stats.piano.judged,2);
});

test('agreement counts users picking the AI recommendation, without the admin, per judge',async()=>{
  const piano=['pianoarrxml','pianoarrmid','pianoyourxml','pianoyourmid'];
  const admin={_id:'admin1'};
  const v=(version,recommended,choice,user='u')=>({instrument:'piano',user_id:user,downloads:piano,piano_choice:choice,
    piano_recommendation:{version,recommended,scores:{arrangement:recommended==='arrangement'?80:60,yourmt3:recommended==='yourmt3'?80:60}}});
  const jobs=[v(4,'arrangement','arrangement'),v(4,'yourmt3','arrangement'),v(4,'arrangement','arrangement'),
    v(4,'arrangement','yourmt3','admin1'),v(3,'yourmt3','arrangement'),v(3,'yourmt3','yourmt3')];
  const db={collection:name=>name==='track_jobs'?{find:()=>({sort:()=>({limit:()=>({toArray:async()=>jobs})})})}:
    name==='users'?{find:()=>({toArray:async()=>[admin]})}:{aggregate:()=>({toArray:async()=>[]})}};
  const stats=await engineStats(db);
  assert.deepStrictEqual(stats.piano.agreement,{choices:3,agreed:2,rate:67});
  assert.deepStrictEqual(stats.piano.previous_agreement,{choices:2,agreed:1,rate:50});
  assert.strictEqual(stats.piano.versions.find(row=>row.key==='yourmt3').chosen,1);  // the admin's pick is not counted
});

test('guitar scores are averaged on the latest guitar judge only',async()=>{
  const downloads=['tab','tabmid','heldtab','heldmid'];
  const jobs=[
    {instrument:'guitare',downloads,auto_recommendation:{version:1,recommended:'original-v1',scores:{'original-v1':100,'held-v1':50}}},
    {instrument:'guitare',downloads,auto_recommendation:{version:2,recommended:'held-v1',scores:{'original-v1':60,'held-v1':70}}},
  ];
  const stats=await engineStats(fakeDb(jobs));
  const score=key=>stats.guitar.versions.find(row=>row.key===key).average_score;
  assert.deepStrictEqual([score('original-v1'),score('held-v1'),stats.guitar.score_version,stats.guitar.scored],[60,70,2,1]);
});
