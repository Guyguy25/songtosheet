'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {smartIntroEnabled}=require('../lib/smart-preview-policy');
const auto={auto_intro:true,start_ms:0,end_ms:30000};
test('smart preview works for all account types and guest sessions',()=>{
  assert.equal(smartIntroEnabled({role:'admin'},auto,false,{}),true);
  assert.equal(smartIntroEnabled({role:'user'},auto,false,{}),true);
  assert.equal(smartIntroEnabled({guest:true},auto,false,{}),true);
  assert.equal(smartIntroEnabled(null,auto,false,{}),false);
});
test('manual selection, full songs, and kill switch stay unchanged',()=>{
  for(const user of [{role:'admin'},{role:'user'},{guest:true}]){
    assert.equal(smartIntroEnabled(user,{start_ms:0,end_ms:30000},false,{}),false);
    assert.equal(smartIntroEnabled(user,{...auto,start_ms:10000,end_ms:40000},false,{}),false);
    assert.equal(smartIntroEnabled(user,auto,true,{}),false);
    assert.equal(smartIntroEnabled(user,auto,false,{TRACK_SMART_INTRO:'0'}),false);
    assert.equal(smartIntroEnabled(user,undefined,false,{}),false);
  }
});
