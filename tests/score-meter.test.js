'use strict';
const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const {DOMParser,XMLSerializer}=require('@xmldom/xmldom');
const meter=require('../backend/web/score-meter.js');

const dom={DOMParser,XMLSerializer};
const source=fs.readFileSync(path.join(__dirname,'fixtures/tab-6-8-written-4-4.musicxml'),'utf8');
const parse=xml=>new DOMParser().parseFromString(xml,'application/xml');
const tags=(node,name)=>Array.from(node.getElementsByTagName(name));
const value=(node,name)=>node.getElementsByTagName(name)[0]?.textContent;

function seconds(xml){
  const doc=parse(xml);
  const divisions=Number(value(doc,'divisions'));
  const tempo=Number(tags(doc,'sound')[0].getAttribute('tempo'));
  const ticks=tags(doc,'note').filter(note=>!note.getElementsByTagName('chord').length)
    .reduce((sum,note)=>sum+Number(value(note,'duration')),0);
  return ticks/divisions*60/tempo;
}
function onsets(xml){
  // Seconds of every sounding attack (tied continuations excluded).
  const doc=parse(xml);
  const divisions=Number(value(doc,'divisions'));
  const tempo=Number(tags(doc,'sound')[0].getAttribute('tempo'));
  const result=[];let position=0;
  for(const note of tags(doc,'note')){
    const chord=note.getElementsByTagName('chord').length;
    const stop=tags(note,'tie').some(tie=>tie.getAttribute('type')==='stop');
    if(!chord&&note.getElementsByTagName('pitch').length&&!stop)result.push(+(position/divisions*60/tempo).toFixed(4));
    if(!chord)position+=Number(value(note,'duration'));
  }
  return result;
}

test('a 6/8 song written in 4/4 at the eighth pulse is re-barred in 6/8 at half the tempo',()=>{
  const info=meter.inspect(source,dom);
  assert.deepStrictEqual(info,{divisions:8,meter:[4,4],bpm:143});
  const xml=meter.transform(source,{meter:[6,8],scale:.5},dom);
  const doc=parse(xml);
  assert.strictEqual(value(doc,'beats'),'6');
  assert.strictEqual(value(doc,'beat-type'),'8');
  assert.strictEqual(value(doc,'per-minute'),'72');
  const bars=tags(doc,'measure');
  const barTicks=6*Number(value(doc,'divisions'))*4/8;
  for(const bar of bars){
    const ticks=tags(bar,'note').filter(note=>!note.getElementsByTagName('chord').length)
      .reduce((sum,note)=>sum+Number(value(note,'duration')),0);
    assert.strictEqual(ticks,barTicks);
  }
  // Each of the four bars opens on the low E, as in the song.
  for(const bar of bars.slice(0,4)){
    const opening=tags(bar,'note')[0];
    assert.strictEqual(value(opening,'step'),'E');
    assert.strictEqual(value(opening,'octave'),'2');
  }
  // Nothing heard changes.
  assert.ok(Math.abs(seconds(xml)-seconds(source))<.43);
  assert.deepStrictEqual(onsets(xml),onsets(source));
});

test('a note crossing a new bar line is split and tied',()=>{
  const xml=meter.transform(source,{meter:[5,8]},dom);
  const doc=parse(xml);
  assert.strictEqual(value(doc,'beats'),'5');
  assert.strictEqual(value(doc,'per-minute'),'143');
  const ties=tags(doc,'tie');
  assert.ok(ties.length>0);
  assert.strictEqual(ties.filter(tie=>tie.getAttribute('type')==='start').length,
    ties.filter(tie=>tie.getAttribute('type')==='stop').length);
  assert.deepStrictEqual(onsets(xml),onsets(source));
});

test('×2 doubles the note values and the tempo shown, same seconds',()=>{
  const xml=meter.transform(source,{scale:2},dom);
  assert.strictEqual(value(parse(xml),'per-minute'),'286');
  assert.deepStrictEqual(onsets(xml),onsets(source));
});

test('scores with several voices (piano) are left alone',()=>{
  const piano=source.replace('<note>','<backup><duration>8</duration></backup><note>');
  assert.strictEqual(meter.inspect(piano,dom),null);
  assert.strictEqual(meter.transform(piano,{meter:[6,8]},dom),null);
});

test('lengths are split into written values',()=>{
  assert.deepStrictEqual(meter.pieces(80,16),[[64,'whole',0],[16,'quarter',0]]);
  assert.deepStrictEqual(meter.pieces(5,16),[[4,'16th',0],[1,'64th',0]]);
});
