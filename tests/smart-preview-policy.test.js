'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {adminSmartIntro}=require('../lib/smart-preview-policy');
const auto={auto_intro:true,start_ms:0,end_ms:30000};
test('pilot is admin-only, even if a normal client submits auto_intro',()=>{
  assert.equal(adminSmartIntro({role:'admin'},auto,false,{}),true);
  assert.equal(adminSmartIntro({role:'user'},auto,false,{TRACK_SMART_INTRO:'1'}),false);
  assert.equal(adminSmartIntro({role:'guest'},auto,false,{}),false);
});
test('manual selection, full songs, and kill switch stay unchanged',()=>{
  const admin={role:'admin'};
  assert.equal(adminSmartIntro(admin,{start_ms:0,end_ms:30000},false,{}),false);
  assert.equal(adminSmartIntro(admin,{...auto,start_ms:10000,end_ms:40000},false,{}),false);
  assert.equal(adminSmartIntro(admin,auto,true,{}),false);
  assert.equal(adminSmartIntro(admin,auto,false,{TRACK_SMART_INTRO:'0'}),false);
});
