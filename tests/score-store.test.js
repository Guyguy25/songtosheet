'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {identity,archive,lookup,persist,hydrate,mayReuse,bucket}=require('../lib/score-store');
const base={youtube_id:'abcdefghi01',instrument:'guitare',format:'tablature',source_content:'mixed',
  preview_limit:30,share_score:true,score_title:'Titre public',excerpt:{start_ms:2000,end_ms:32000}};
const exportsA={musicxml:'PEEvPg==',mid:'YWJj',tab:'QUI='};
const ready={...base,_id:'first',title:'private',user_id:'first',status:'completed',downloads:Object.keys(exportsA),
  exports:exportsA,plays:[1],rating:4,lease:'no',full_jobs:{secret:1},guest_expires_at:new Date()};
function fixture(){
  const rows=new Map(),objects=new Map(),jobs=new Map([[ready._id,{...ready}]]);
  const io=async(k,b)=>b?objects.set(k,b):objects.get(k);
  const db={collection:name=>{
    const docs=name==='track_jobs'?jobs:rows;
    return {
      async updateOne(f,u){
        if(!docs.has(f._id)&&u.$setOnInsert)docs.set(f._id,u.$setOnInsert);
        const row=docs.get(f._id);
        Object.assign(row,u.$set||{});
        for(const k in u.$unset)delete row[k];
      },
      async findOne(f){return [...docs.values()].find(x=>Object.entries(f).every(([k,v])=>x[k]===v));},
      find(f){return {limit(){return this},async toArray(){
        return [...docs.values()].filter(x=>f._id?.$in.includes(x._id));
      }}}
    };
  }};
  return {db,rows,objects,jobs,io};
}
test('guided guitar reuses historical arrangements while preserving the new player choices',async()=>{
  const {db,io}=fixture();
  const j={...ready,guitar_compare:true,guitar_judge:true,guitar_goal:'original',guitar_vocals:true,
    guitar_presence:'yes',smart_intro:true,excerpt:{start_ms:0,end_ms:30000},guitar_sound:'studio'};
  const files={...exportsA,tabmid:'aA==',solotab:'aA==',solomid:'aA==',heldtab:'aA==',heldmid:'aA==',rhythmtab:'aA==',rhythmmid:'aA=='};
  const rec=await archive(db,{...j,exports:files,downloads:Object.keys(files),solo_engine:'guitararranger-v2'},io);
  for(const guitar_goal of ['solo','chords','original']){
    const viewer={...base,guitar_compare:true,guitar_judge:true,guitar_goal,guitar_vocals:true,
      guitar_presence:'no',smart_intro:true,excerpt:j.excerpt,guitar_sound:'nylon'};
    for(const delta of [{guitar_vocals:false,source_content:'instrumental'},{excerpt:base.excerpt},
      {guitar_compare:false},{preview_limit:undefined,variant:'solo-v2'},{share_score:false}]){
      assert.equal(await lookup(db,{...viewer,...delta},io),false);
    }
    assert.ok(await lookup(db,{...viewer,smart_intro:false},io));
    assert.ok(await lookup(db,viewer,io));
    assert.equal(viewer.guitar_goal,guitar_goal);
    assert.equal(viewer.guitar_sound,'nylon');
    assert.equal(viewer.guitar_presence,'no');
    assert.equal(viewer.score_ref,rec._id);
    assert.deepEqual((await hydrate(db,viewer,io)).exports,files);
  }
});
test('missing arrangements and shifted introductions cannot substitute for the requested version',async()=>{
  const {db,io}=fixture();
  const j={...ready,guitar_compare:true,guitar_goal:'original',excerpt:{start_ms:0,end_ms:30000}};
  await archive(db,{...j,smart_intro:true,effective_excerpt:base.excerpt},io);
  assert.equal(await lookup(db,{...j},io),false);
  await archive(db,j,io);
  for(const guitar_goal of ['solo','chords'])assert.equal(await lookup(db,{...j,guitar_goal},io),false);
  const other=fixture();
  await archive(other.db,j,other.io);
  assert.equal(await lookup(other.db,{...j,smart_intro:true},other.io),false);
});
test('exact boundaries, variants, source, instrument and smart intro are separate',()=>{
  for(const delta of [{excerpt:{start_ms:2001,end_ms:32001}},{smart_intro:true},{instrument:'piano'},
    {source_content:'instrumental'},{capo:1},{guitar_goal:'solo'},{guitar_compare:true},{score_title:'Other'},
    {preview_limit:undefined,variant:'original-v1'}])assert.notEqual(identity(base),identity({...base,...delta}));
  const full={...base,preview_limit:undefined,variant:'original-v1'};
  assert.notEqual(identity(full),identity({...full,variant:'solo-v2'}));
  assert.equal(identity({...base,guitar_sound:'nylon'}),identity(base));
  assert.equal(identity({...base,youtube_id:undefined}),null);
});
test('second user gets an immutable score after guest expiry; no identity or rights copied',async()=>{
  const {db,jobs,rows,objects,io}=fixture();
  await persist(db,'first',io);
  assert.ok(!jobs.get('first').exports);
  jobs.clear();
  assert.ok(await mayReuse(db,base.youtube_id));
  assert.equal(objects.size,1);
  assert.equal(rows.size,1);
  assert.ok(!JSON.stringify([...rows.values()]).includes('private'));
  const viewer={...base,user_id:'second',title:'mine',guitar_sound:'nylon'};
  assert.ok(await lookup(db,viewer,io));
  assert.equal(viewer.title,'mine');assert.equal(viewer.user_id,'second');
  assert.equal(viewer.active,false);
  for(const field of ['full_jobs','rating','plays','lease','guest_expires_at','exports'])assert.ok(!(field in viewer));
  assert.deepEqual((await hydrate(db,viewer,io)).exports,exportsA);
  assert.equal(await lookup(db,{...base,share_score:false},io),false);
  assert.equal(await lookup(db,{...base,preview_limit:undefined,variant:'original-v1'},io),false);
});
test('unverified R2 writes keep compressed Mongo files readable',async()=>{
  const {db,rows,jobs}=fixture();
  await persist(db,'first',async()=>Buffer.from('bad'));
  assert.equal([...rows.values()][0].storage,'mongo');
  assert.deepEqual((await hydrate(db,jobs.get('first'))).exports,exportsA);
});
test('a corrupt hit queues normal processing without granting access',async()=>{
  const {db,io}=fixture();
  await archive(db,{...ready,exports:{...exportsA,mid:base.youtube_id}},io);
  const j={...base,status:'queued',active:true};
  assert.equal(await lookup(db,j,async()=>Buffer.from('corrupt')),false);
  assert.ok(j.active&&!j.score_ref);
});
test('private imports, missing MIDI and incomplete full exports are not shared',async()=>{
  const {db,io,rows}=fixture();
  for(const delta of [{youtube_id:null},{share_score:false},{status:'failed'},{exports:{musicxml:'x'}},
     {preview_limit:undefined,variant:'original-v1'}])assert.equal(await archive(db,{...ready,...delta},io),null);
  assert.equal(rows.size,0);
});
test('signed requests target only the private bucket and preserve bytes',async t=>{
  let blob;
  t.mock.method(global,'fetch',async req=>{
    assert.equal(new URL(req.url).pathname,'/tablurio-scores/v1/'+'b'.repeat(64)+'.json.gz');
    assert.match(req.headers.get('authorization'),/^AWS4-HMAC-SHA256/);
    if(req.method==='PUT')blob=Buffer.from(await req.arrayBuffer());
    return new Response(blob);
  });
  const io=bucket({SCORES_R2_ACCOUNT:'a'.repeat(32),SCORES_R2_ACCESS_KEY:'fake',SCORES_R2_SECRET_KEY:'dummy'});
  await io('b'.repeat(64),Buffer.from('abc'));
  assert.equal(String(await io('b'.repeat(64))),'abc');
  await assert.rejects(io('../test'));
});
test('concurrent playback fetches one bundle and retries failed reads',async()=>{
  const {db,io}=fixture(),rec=await archive(db,ready,io);
  const load=require('../lib/score-store').sharedReads();
  await assert.rejects(load(rec,async()=>Buffer.from('bad')));
  let calls=0;
  const fetchObject=k=>{calls++;return io(k)};
  const results=await Promise.all(Array.from({length:6},()=>load(rec,fetchObject)));
  assert.equal(calls,1);
  for(const result of results)assert.deepEqual(result,exportsA);
});
