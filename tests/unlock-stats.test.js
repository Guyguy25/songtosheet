'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {unlockStats,MIN_SHOWN,resetCache}=require('../lib/unlock-stats');

const NOW=new Date('2026-11-29T14:00:00Z');
function fakeDb(weekCount,usedPreviews){
  const queries=[];
  return {queries,collection:()=>({countDocuments:async filter=>{
    queries.push(filter);
    return filter.user_id?usedPreviews:weekCount;
  }})};
}
const freeUser={_id:'u1',role:'user',billing:{tier:'free'}};
const proUser={_id:'u2',role:'user',billing:{tier:'lifetime',active:true}};

test('montre le vrai nombre de morceaux de la semaine au-delà du seuil, et les aperçus restants',async()=>{
  resetCache();
  const db=fakeDb(143,1);
  const stats=await unlockStats(db,freeUser,NOW);
  assert.deepEqual(stats,{songs_week:143,previews_left:2,free_previews:3});
  const week=db.queries.find(q=>!q.user_id);
  assert.equal(week.status,'completed');
  assert.equal(week.finished_at.$gte.toISOString(),'2026-11-22T14:00:00.000Z');
});

test('un petit chiffre n’est pas affiché',async()=>{
  resetCache();
  const stats=await unlockStats(fakeDb(MIN_SHOWN-1,0),freeUser,NOW);
  assert.equal(stats.songs_week,null);
  assert.equal(stats.previews_left,3);
});

test('un compte payant n’a pas de limite d’aperçus',async()=>{
  resetCache();
  const stats=await unlockStats(fakeDb(50,0),proUser,NOW);
  assert.equal(stats.previews_left,null);
});
