'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');

const window={};
vm.runInNewContext(readFileSync(join(__dirname,'../assets/guitar-result-comparison.js'),'utf8'),{window});
const {defaultVersion}=window.SongToSheetGuitarComparison;
const v=(key,source)=>({key,recommended:Boolean(source),recommendation_source:source||null});

test('version ouverte : celle de l’IA, même si la communauté en préfère une autre',()=>{
  assert.equal(defaultVersion({versions:[v('original-v1','votes'),v('held-v1','ai')],selected:null}),'held-v1');
});
test('version ouverte : un choix déjà fait par la personne reste prioritaire',()=>{
  assert.equal(defaultVersion({versions:[v('solo','ai'),v('playable')],selected:'playable'}),'playable');
});
test('version ouverte : un choix qui n’existe plus revient à celle de l’IA',()=>{
  assert.equal(defaultVersion({versions:[v('solo'),v('arrangement','ai')],selected:'disparue'}),'arrangement');
});
test('version ouverte sans avis de l’IA : communauté, puis relevé d’origine, puis première',()=>{
  assert.equal(defaultVersion({versions:[v('original-v1'),v('rhythm-v1','votes')]}),'rhythm-v1');
  assert.equal(defaultVersion({versions:[v('rhythm-v1'),v('original-v1')]}),'original-v1');
  assert.equal(defaultVersion({versions:[v('solo'),v('playable')]}),'solo');
  assert.equal(defaultVersion({versions:[]}),null);
});
