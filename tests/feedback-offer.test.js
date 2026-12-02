'use strict';
const test=require('node:test');
const assert=require('node:assert');
const {ObjectId}=require('mongodb');
const f=require('../lib/feedback-offer.js');
const {effectiveTier}=require('../lib/billing.js');
const {TEMPLATES,TEMPLATES_EN}=require('../lib/email.js');
const NOW=new Date('2026-12-03T12:00:00Z');
const full={instrument:'guitar',level:'beginner',source:'tiktok',before:'free_sites',hesitation:'price',disappointed:'very'};

test('answers: required ones checked, unknown choices dropped, text trimmed and capped',()=>{
  assert.deepStrictEqual(f.cleanAnswers(full).answers,full);
  assert.strictEqual(f.cleanAnswers({...full,level:undefined}).error,'missing:level');
  assert.strictEqual(f.cleanAnswers({...full,source:'hack'}).error,'missing:source');
  const a=f.cleanAnswers({...full,worst_song:'  Rehab  ',one_change:'x'.repeat(5000),call:'maybe',extra:'no'}).answers;
  assert.strictEqual(a.worst_song,'Rehab');
  assert.strictEqual(a.one_change.length,1000);
  assert.ok(!('call' in a)&&!('extra' in a));
});

test('the personal link is signed per account',()=>{
  const id=String(new ObjectId()),other=String(new ObjectId());
  assert.ok(f.validToken(id,f.tokenOf(id)));
  assert.ok(!f.validToken(other,f.tokenOf(id)));
  assert.ok(!f.validToken(id,'nope'));
  assert.match(f.linkOf(id,'en'),/\/avis\?u=[a-f0-9]{24}&t=[a-f0-9]{32}&lang=en$/);
});

test('the gift is 30 days of Starter, then the account is free again',()=>{
  const billing=f.giftBilling('abc',NOW);
  assert.strictEqual(effectiveTier({billing},NOW),'starter');
  assert.strictEqual(effectiveTier({billing},new Date(+NOW+29*86400000)),'starter');
  assert.strictEqual(effectiveTier({billing},new Date(+NOW+31*86400000)),'free');
  assert.strictEqual(billing.gift,'feedback');
  assert.strictEqual(billing.cancel_at_period_end,true);
});

test('the email offers one month of Starter, in French and English, with the link and unsubscribe',()=>{
  const data={name:'Léa',url:'https://tablurio.com/avis?u=1&t=2',unsubscribe:'https://tablurio.com/api/desabonnement?u=1&t=3'};
  const fr=TEMPLATES.feedback_offer(data),en=TEMPLATES_EN.feedback_offer(data);
  assert.match(fr.subject,/Starter/);
  assert.match(fr.html,/Salut Léa/);
  assert.match(fr.html,/un morceau complet par jour/);
  assert.ok(fr.html.includes('avis?u=1&amp;t=2')&&fr.html.includes('desabonnement'));
  assert.match(en.html,/one full song a day/);
  assert.ok(!/\b(Pro|Lifetime|annuel|yearly)\b/.test(fr.html+en.html));
});
