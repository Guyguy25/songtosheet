const {MongoClient,ObjectId}=require('mongodb'),assert=require('node:assert/strict');
const store=require('../lib/score-store'),{createFullSong}=require('../lib/full-song');
const client=new MongoClient('mongodb://127.0.0.1:27017');
const db=client.db('isolated_score_check'),jobs=db.collection('track_jobs');
process.env.YOUTUBE_DATA_API_KEY='mock';
global.fetch=async()=>new Response(JSON.stringify({items:[{id:'abcdefghijk',status:{privacyStatus:'public'},snippet:{title:'Arpege QA'},contentDetails:{duration:'PT46S'}}]}));
const base={title:'Arpege QA',score_title:'Arpege QA',youtube_id:'abcdefghijk',instrument:'guitare',format:'tablature',
  source_content:'instrumental',share_score:true,preview_limit:30,guitar_compare:true,capo:0,guitar_goal:'original'};
async function complete(id,exports){
  await jobs.updateOne({_id:id},{$set:{status:'completed',active:false,exports,downloads:Object.keys(exports)}});
  await store.persist(db,id);
  const x=await jobs.findOne({_id:id});
  assert.ok(x.score_ref&&!x.exports);
  assert.deepEqual((await store.hydrate(db,x)).exports,exports);
}
async function request(miss){
  const u={_id:new ObjectId()}, j={...base,_id:new ObjectId(),user_id:u._id,title:'Private title'};
  const t=performance.now();
  assert.ok(await store.lookup(db,j));
  await jobs.insertOne(j);
  const result=await store.hydrate(db,await jobs.findOne({_id:j._id,user_id:u._id}));
  assert.deepEqual(result.exports,require('../preview.json'));
  console.log('QA preview MongoDB retrieval ms',Math.round(performance.now()-t));
  await db.collection('users').insertOne(u);
  const input={id:String(j._id),variant:'original-v1'};
  assert.equal((await createFullSong(db,u,input)).status,402);
  u.billing={membership_id:'mem'+u._id,tier:'starter',status:'active',active:true,period_end:new Date(Date.now()+86400000),updated_at:new Date()};
  await db.collection('users').updateOne({_id:u._id},{$set:{billing:u.billing}});
  let wake=0;
  const reply=await createFullSong(db,u,input,new Date(),async()=>wake++);
  assert.equal(reply.status,201);assert.equal(wake,miss?1:0);
  return jobs.findOne({_id:new ObjectId(reply.body.id)});
}
(async()=>{
  if(process.argv[2]==='preview'){
    await require('../lib/track-jobs').prepareTracks(db);
    const id=new ObjectId();
    await jobs.insertOne({...base,_id:id,user_id:new ObjectId()});
    await complete(id,require('../preview.json'));
    await jobs.deleteOne({_id:id});
    assert.equal((await request(true)).status,'queued');
  }else{
    const full=require('../full.json');
    assert.ok(full.pdf&&full.musicxml!==require('../preview.json').musicxml);
    const j=await jobs.findOne({status:'queued',variant:'original-v1'});
    await complete(j._id,full);
    assert.deepEqual((await store.hydrate(db,await request(false))).exports,full);
    console.log('QA full cache OK with PDF and no second wake');
  }
})().catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1}).finally(()=>client.close());
