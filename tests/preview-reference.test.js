'use strict';
const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const source=file=>fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8');

test('reference requires a matching, completed and unlocked preview with unexpired audio',async()=>{
  const code=source('api/track.js').split('async function previewReference')[1].split('async function reviewAudio')[0];
  const get=vm.runInNewContext('(async function previewReference'+code+')',{
    Buffer,PREVIEW_SECONDS:30,isId:id=>id==='demo',trackFilter:(id,u)=>({_id:id,user_id:u._id}),
    previewLocked:(user,job)=>job.preview_locked,purchaseOf:async()=>false,json:(res,status)=>status
  });
  const req={query:{id:'demo'}},res={setHeader(){},status(s){return {send:()=>s}}};
  let locked=false,expired=false;
  const db={collection:name=>({findOne:async q=>{
    if(name==='track_jobs'){
      assert.equal(q.preview_limit,30);assert.equal(q.status,'completed');assert.ok(q.reference_until.$gt);
      return q.user_id===1?{_id:'demo',preview_locked:locked}:null;
    }
    assert.equal(name,'track_review_audio');assert.equal(q._id,'demo:preview-ref');assert.equal(q.job_id,'demo');
    assert.ok(q.expires_at.$gt);return expired?null:{data:'YWJj'};
  }})};
  const read=id=>get(db,req,res,{_id:id});
  assert.equal(await read(2),404);assert.equal(await read(1),200);
  locked=true;assert.equal(await read(1),404);
  locked=false;expired=true;assert.equal(await read(1),404);
});

test('audition switches without restarting, follows the score and stops on disposal',async()=>{
  const code=source('assets/guitar-result-comparison.js').split('  function mount(root, job,')[0];
  let clip,level,volume,playing=true,pos=7,switched=false;
  class Audio{
    constructor(){clip=this;this.paused=true;this.duration=30}
    play(){this.paused=false;return Promise.resolve()}
    pause(){this.paused=true}
    load(){}
    removeAttribute(){}
  }
  const nodes=[];
  function element(){const el={append(){},prepend(){},querySelectorAll(){return []},setAttribute(k,v){this[k]=v},classList:{add(){}},addEventListener(){}};nodes.push(el);return el}
  const ctx={document:{createElement:element,documentElement:{lang:'fr'}},Audio,URL:{createObjectURL:()=>'',revokeObjectURL(){}},
    fetch:async()=>({ok:true,blob:async()=>({})})};
  vm.runInNewContext(code+'this.start=audition;})();',ctx);
  const controller=new AbortController(),player={position:()=>pos,playing:()=>playing,setTranscriptionLevel:v=>level=v,setVocalVolume:v=>volume=v};
  const card={available:true,listen:{disabled:false},player},speed={value:'1',addEventListener(){},dispatchEvent(){}};
  const panel=ctx.start(element(),{preview_limit:30,reference_available:true,id:'demo'},controller.signal,false,speed,{max:30},{},[card,card],()=>({active:card,focused:card,position:pos,voiceVolume:.4}),()=>switched=true);
  await new Promise(resolve=>setImmediate(resolve));clip.oncanplay();
  const click=name=>nodes.find(n=>n.textContent===name).onclick();
  click('Audio original');assert.equal(level,0);assert.equal(clip.currentTime,7);assert.equal(clip.paused,false);
  speed.value='.5';pos=16;panel.update(pos);assert.equal(clip.currentTime,16);assert.equal(clip.playbackRate,.5);
  click('Les deux');assert.ok(level>0);assert.equal(volume,0);
  click('Essayer une autre version →');assert.ok(switched);
  click('Ma tablature');assert.equal(level,1);assert.equal(clip.paused,true);assert.equal(volume,.4);
  click('Les deux');controller.abort();assert.equal(clip.paused,true);
});
