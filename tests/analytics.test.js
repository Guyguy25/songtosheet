'use strict';
const test=require('node:test');
const assert=require('node:assert');
const {ObjectId}=require('mongodb');
const {collect,stats,sourceOf,channelOf,device,browser}=require('../lib/analytics.js');

function fakeDb(){
  const data={};
  const ok=(d,f)=>Object.entries(f).every(([k,v])=>{
    const a=d[k];
    if(v&&typeof v==='object'&&!(v instanceof ObjectId)&&!(v instanceof Date)){
      if('$gte' in v)return a!=null&&new Date(a)>=v.$gte;
      if('$ne' in v)return a!==v.$ne;
      if('$exists' in v)return (a!==undefined)===v.$exists;
    }
    return v instanceof ObjectId?a?.equals?.(v):a===v;
  });
  return {data,collection:name=>{
    const docs=data[name]??=[];
    return {
      find:f=>{const list=docs.filter(d=>ok(d,f));const c={limit:()=>c,toArray:async()=>list};return c;},
      updateOne:async(f,u,o={})=>{
        let d=docs.find(x=>ok(x,f));
        if(!d&&o.upsert){d={...u.$setOnInsert};docs.push(d);}
        if(!d)return;
        Object.assign(d,u.$set||{});
        for(const [k,v] of Object.entries(u.$inc||{}))d[k]=(d[k]||0)+v;
        for(const [k,v] of Object.entries(u.$min||{})){const [a,b]=k.split('.');d[a]??={};if(!d[a][b]||v<d[a][b])d[a][b]=v;}
        for(const [k,v] of Object.entries(u.$max||{})){const [a,b]=k.split('.');d[a]??={};if(!d[a][b]||v>d[a][b])d[a][b]=v;}
      }};
  }};
}
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.1.0 BytedanceWebview/d8a21c6';
const req=(ua,country='FR')=>({headers:{'user-agent':ua,'x-vercel-ip-country':country}});
const NOW=new Date('2026-11-20T12:00:00Z');

test('sources come from the utm tag, the in-app browser, then the referrer',()=>{
  assert.strictEqual(sourceOf({utm_source:'TikTok'}),'tiktok');
  assert.strictEqual(sourceOf({},IPHONE),'tiktok');
  assert.strictEqual(sourceOf({referrer:'https://www.google.fr/'}),'google');
  assert.strictEqual(sourceOf({referrer:'https://tablurio.com/tarifs'}),'direct');
  assert.strictEqual(sourceOf({}),'direct');
  assert.strictEqual(device(IPHONE),'Mobile');
  assert.strictEqual(browser(IPHONE),'TikTok (in-app)');
});

test('bots and malformed ids are not recorded',async()=>{
  const db=fakeDb();
  assert.strictEqual((await collect(db,req('Googlebot/2.1'),{visitor:'abcdefghijklmnop1234',step:'view'},null)).status,204);
  assert.strictEqual((await collect(db,req(IPHONE),{visitor:'x',step:'view'},null)).status,400);
  assert.strictEqual((db.data.analytics_visitors||[]).length,0);
});

test('the funnel follows a TikTok visitor from the landing page to a paid plan',async()=>{
  const db=fakeDb();
  const user={_id:new ObjectId(),email:'a@b.fr',created_at:new Date('2026-11-20T10:05:00Z'),
    billing:{active:true,tier:'starter',period_end:new Date('2026-12-20T00:00:00Z')}};
  db.data.users=[user,{_id:new ObjectId(),role:'admin',email:'admin@x.fr',created_at:NOW}];
  db.data.track_jobs=[{user_id:user._id,created_at:new Date('2026-11-20T10:06:00Z'),preview_limit:30,status:'completed'},
    {user_id:user._id,created_at:new Date('2026-11-20T10:20:00Z'),variant:'solo',status:'completed'}];
  const t=new Date('2026-11-20T10:00:00Z');
  await collect(db,req(IPHONE,'US'),{visitor:'visitor-tiktok-0001',step:'view',path:'/'},null,t);
  await collect(db,req(IPHONE,'US'),{visitor:'visitor-tiktok-0001',step:'engaged'},null,t);
  await collect(db,req(IPHONE,'US'),{visitor:'visitor-tiktok-0001',step:'identify'},user,t);
  // A server bot: views the page, never interacts.
  await collect(db,req('Mozilla/5.0 (X11; Linux x86_64) Chrome/120','NL'),{visitor:'visitor-robot-00001',step:'view'},null,t);
  const result=await stats(db,{days:7},NOW);
  assert.strictEqual(result.kpis.visitors,1);
  assert.strictEqual(result.kpis.bots,1);
  assert.deepStrictEqual(result.funnel.map(s=>s.value),[1,1,1,1,1,1]);
  assert.strictEqual(result.kpis.paying,1);
  assert.strictEqual(result.kpis.mrr,10);
  assert.strictEqual(result.breakdowns.source[0].key,'tiktok');
  assert.strictEqual(result.recent[0].source,'tiktok');
  assert.strictEqual(result.recent[0].country,'US');
  assert.strictEqual(result.series.reduce((n,d)=>n+d.signups,0),1);
});

test('an untagged visit from the TikTok app is counted as the bio link',async()=>{
  const db=fakeDb();
  await collect(db,req(IPHONE),{visitor:'visitor-plain-link-01',step:'view',path:'/'},null,NOW);
  const v=db.data.analytics_visitors[0];
  assert.strictEqual(v.source,'tiktok');
  assert.strictEqual(v.medium,'bio');
});

test('Instagram and Meta are told apart, Meta link checkers are robots',()=>{
  assert.strictEqual(sourceOf({},'Mozilla/5.0 (iPhone) Instagram 309.0.0'),'instagram');
  assert.strictEqual(sourceOf({referrer:'https://l.instagram.com/'}),'instagram');
  assert.strictEqual(sourceOf({},'Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/440.0]'),'meta');
  assert.strictEqual(sourceOf({referrer:'https://m.facebook.com/'}),'meta');
  assert.strictEqual(sourceOf({utm_source:'instagram'},'Mozilla/5.0 [FBAN/FBIOS]'),'instagram');
  assert.ok(require('../lib/analytics.js').BOT.test('meta-externalagent/1.1'));
});

test('the dashboard lists what was generated, by instrument',async()=>{
  const db=fakeDb();
  const user={_id:new ObjectId(),email:'g@b.fr',created_at:new Date('2026-11-20T09:00:00Z')};
  db.data.users=[user];
  db.data.track_jobs=[
    {user_id:user._id,created_at:new Date('2026-11-20T10:00:00Z'),finished_at:new Date('2026-11-20T10:01:05Z'),preview_limit:30,status:'completed',instrument:'guitare',title:'Rehab',youtube_id:'abcdefghijk',guitar_goal:'solo'},
    {user_id:user._id,created_at:new Date('2026-11-20T10:05:00Z'),variant:'yourmt3',status:'failed',instrument:'piano',title:'Back To Black'}];
  const result=await stats(db,{days:7},NOW);
  assert.strictEqual(result.generations[0].title,'Back To Black');
  assert.strictEqual(result.generations[1].seconds,65);
  assert.strictEqual(result.generations[1].account,'g@b.fr');
  assert.deepStrictEqual(result.instruments.map(i=>[i.key,i.previews,i.full,i.failed]).sort(),[
    ['guitare-acoustique',0,0,0],['guitare-ancien',1,0,0],['guitare-classique',0,0,0],['piano',0,1,1]]);
  assert.strictEqual(result.performance.find(g=>g.group==='Guitare · aperçu').before.avg,65);
  assert.strictEqual(result.performance.find(g=>g.group==='Piano · entier').before.failed,1);
});

test('channelOf groups sources into SEO, AI, social, direct and other sites',()=>{
  assert.strictEqual(channelOf(sourceOf({referrer:'https://www.google.fr/'})),'organic');
  assert.strictEqual(channelOf(sourceOf({referrer:'https://www.bing.com/search?q=tablurio'})),'organic');
  assert.strictEqual(channelOf(sourceOf({referrer:'https://www.qwant.com/'})),'organic');
  assert.strictEqual(channelOf(sourceOf({referrer:'https://gemini.google.com/app'})),'ai');
  assert.strictEqual(channelOf(sourceOf({referrer:'https://chatgpt.com/'})),'ai');
  assert.strictEqual(channelOf('tiktok'),'social');
  assert.strictEqual(channelOf('direct'),'direct');
  assert.strictEqual(channelOf('inconnue'),'direct');
  assert.strictEqual(channelOf('lepetitmusicien.fr'),'referral');
});

test('dernière source non directe : seulement à l’entrée d’une visite venue d’ailleurs',async()=>{
  const {collect}=require('../lib/analytics');
  const calls=[];
  const db={collection:()=>({updateOne:async(filter,update)=>{calls.push(update);}})};
  const req={headers:{'user-agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537.36'}};
  const visitor='abcdefghijklmnopqrst';
  await collect(db,req,{visitor,step:'view',path:'/tablature-guitare',referrer:'https://www.google.com/',entry:1});
  await collect(db,req,{visitor,step:'view',path:'/tarifs',referrer:'https://www.google.com/'});
  await collect(db,req,{visitor,step:'view',path:'/',referrer:'',entry:1});
  assert.equal(calls[0].$set.last_touch.source,'google');
  assert.equal(calls[0].$set.last_touch.landing,'/tablature-guitare');
  assert.equal(calls[1].$set.last_touch,undefined,'navigation interne : pas une nouvelle arrivée');
  assert.equal(calls[2].$set.last_touch,undefined,'visite directe : on garde la dernière source non directe');
  assert.equal(calls[0].$setOnInsert.source,'google');
});

test('collect : l’attente du premier aperçu est gardée une seule fois, fenêtre et liste des offres sont distinctes',async()=>{
  const db=fakeDb();
  const id='visitor-wait-00000001';
  await collect(db,req(IPHONE),{visitor:id,step:'view',path:'/'},null);
  await collect(db,req(IPHONE),{visitor:id,step:'preview_ready',wait:47},null);
  await collect(db,req(IPHONE),{visitor:id,step:'preview_ready',wait:300},null);
  await collect(db,req(IPHONE),{visitor:id,step:'preview_ready',wait:99999},null);
  await collect(db,req(IPHONE),{visitor:id,step:'offer_open'},null);
  const v=db.data.analytics_visitors[0];
  assert.strictEqual(v.gen_wait,47);
  assert.ok(v.steps.preview_ready);
  assert.ok(v.steps.offer_open);
  assert.strictEqual(v.steps.pricing,undefined,'ouvrir la fenêtre n’est pas voir les offres');
});


test('selected excerpts include exact historical bounds, guest jobs, original preview of full generation and a period breakdown',async()=>{
  const db=fakeDb();
  const user={_id:new ObjectId(),email:'excerpt@example.com',created_at:NOW};
  const admin={_id:new ObjectId(),role:'admin',email:'admin@example.com',created_at:NOW};
  const guest=new ObjectId(),origin=new ObjectId();
  const at=new Date('2026-11-20T10:00:00Z');
  const old=new Date('2026-10-20T10:00:00Z');
  const offset={start_ms:75250,end_ms:105250};
  db.data.users=[user,admin];
  const preview=(title,excerpt,extra={})=>({_id:new ObjectId(),user_id:user._id,created_at:at,title,preview_limit:30,status:'completed',...(excerpt?{excerpt}:{}),...extra});
  db.data.track_jobs=[
    preview('Default',{start_ms:0,end_ms:30000}),
    preview('Short',{start_ms:0,end_ms:19500}),
    preview('Offset',offset,{user_id:guest,guest_expires_at:NOW}),
    preview('Unrecorded',null),
    preview('Invalid',{start_ms:1000,end_ms:0}),
    preview('Old preview',offset,{_id:origin,created_at:old}),
    preview('Admin',offset,{user_id:admin._id}),
    {_id:new ObjectId(),user_id:user._id,created_at:at,title:'Full',variant:'solo',parent_id:origin,status:'completed'},
    {_id:new ObjectId(),user_id:admin._id,created_at:at,title:'Excluded',variant:'solo',status:'completed'},
    {_id:new ObjectId(),user_id:user._id,created_at:at,title:'No parent',variant:'solo',status:'completed'},
  ];
  const collection=db.collection,projections=[];
  db.collection=name=>{const c=collection(name);if(name==='track_jobs'){const find=c.find;c.find=(f,opt)=>{projections.push(opt?.projection);return find(f);};}return c;};
  const result=await stats(db,{days:7},NOW);
  const byTitle=Object.fromEntries(result.generations.map(g=>[g.title,g]));
  assert.deepStrictEqual(result.excerpts,{total:5,default:1,start:1,offset:1,unknown:2});
  assert.deepStrictEqual(byTitle.Default.excerpt,{start_ms:0,end_ms:30000,kind:'default'});
  assert.deepStrictEqual(byTitle.Short.excerpt,{start_ms:0,end_ms:19500,kind:'start'});
  assert.deepStrictEqual(byTitle.Offset.excerpt,{...offset,kind:'offset'});
  assert.strictEqual(byTitle.Offset.account,'Visiteur sans compte');
  assert.strictEqual(byTitle.Unrecorded.excerpt,null);
  assert.strictEqual(byTitle.Invalid.excerpt,null);
  assert.strictEqual(byTitle['No parent'].excerpt,null);
  assert.deepStrictEqual(byTitle.Full.excerpt,{...offset,kind:'offset'});
  assert.ok(!byTitle.Admin&&!byTitle.Excluded&&!byTitle['Old preview']);
  assert.ok(projections.slice(0,2).every(p=>p.excerpt===1));
  assert.ok(result.users[0].events.some(e=>e.detail.includes('1:15,25 – 1:45,25')));
});

test('all generations in the period are available for the dashboard show-more control',async()=>{
  const db=fakeDb();
  const user={_id:new ObjectId(),email:'all@example.com',created_at:NOW};
  db.data.users=[user];
  db.data.track_jobs=Array.from({length:65},(_,i)=>({_id:new ObjectId(),user_id:user._id,created_at:NOW,title:'Track '+i,preview_limit:30,excerpt:{start_ms:0,end_ms:30000},status:'completed'}));
  const result=await stats(db,{days:7},NOW);
  assert.strictEqual(result.generations.length,65);
  assert.strictEqual(result.excerpts.default,65);
});

test('a returning account revisiting the paywall counts in period activity, not acquisition',async()=>{
  const db=fakeDb(),now=new Date('2026-12-29T22:00:00Z'),yesterday=new Date('2026-12-28T15:00:00Z'),today=new Date('2026-12-29T16:00:00Z');
  const user={_id:new ObjectId(),created_at:yesterday,email:'old@example.test',
    first_paid_at:today,billing:{tier:'starter',active:true,period_end:new Date('2027-01-29T16:00:00Z')}};
  db.data.users=[user];
  const body={visitor:'visitor-returning-0001',step:'pricing',path:'/tarifs'};
  await collect(db,req(IPHONE),body,user,yesterday);
  await collect(db,req(IPHONE),body,user,today);
  const visit=db.data.analytics_visitors[0];
  assert.strictEqual(visit.steps.pricing,yesterday);
  assert.strictEqual(visit.last_steps.pricing,today);
  const r=await stats(db,{days:1},now);
  assert.strictEqual(r.tunnel.all.account,0);
  assert.strictEqual(r.tunnel.all.paid,0);
  assert.deepStrictEqual(r.tunnel.payment_activity.viewed_users,[String(user._id)]);
  assert.deepStrictEqual(r.tunnel.payment_activity.buyer_users,[String(user._id)]);
  assert.deepStrictEqual(r.tunnel.payment_activity.older_buyer_users,[String(user._id)]);
});

test('overview distinguishes ready previews, failed attempts and full songs across midnight',async()=>{
  const db=fakeDb(),now=new Date('2026-12-30T04:00:00Z'),created_at=new Date('2026-12-29T15:00:00Z');
  const users=db.data.users=[0,1,2].map(n=>({_id:new ObjectId(),email:n+'@example.test',created_at}));
  db.data.track_jobs=users.map(({_id},i)=>({_id:new ObjectId(),user_id:_id,created_at,status:i===1?'failed':'completed',
    ...(i===2?{variant:'solo'}:{preview_limit:30})}));
  const result=await stats(db,{days:1},now);
  assert.strictEqual(result.kpis.signups,3);
  assert.deepStrictEqual(result.users.filter(u=>u.preview_ready).map(u=>u.email),['0@example.test']);
});
