'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {tunnel,landingPage}=require('../lib/tunnel');

const NOW=new Date('2026-11-26T18:00:00Z');
const channelOf=s=>s==='google'?'organic':s==='direct'?'direct':'social';

function scenario(){
  const users=[
    {_id:'a',created_at:new Date('2026-11-20T10:05:00Z'),first_paid_at:new Date('2026-11-20T10:30:00Z'),billing:{tier:'pro'}}, // paye
    {_id:'b',created_at:new Date('2026-11-21T09:00:00Z')},                                                                     // compte, paywall, pas payé
    {_id:'c',created_at:new Date('2026-11-22T09:00:00Z')},                                                                     // compte sans générer
    {_id:'old',created_at:new Date('2026-09-01T09:00:00Z'),first_paid_at:new Date('2026-09-01T10:00:00Z'),billing:{tier:'free'}} // ancien compte
  ];
  const visitors=[
    {_id:'v1',first_seen:new Date('2026-11-20T10:00:00Z'),source:'tiktok',landing:'/',human:true,user_id:'a',steps:{preview:1}},
    {_id:'v2',first_seen:new Date('2026-11-21T08:58:00Z'),source:'tiktok',landing:'/',human:true,user_id:'b',steps:{preview:1,preview_end:1,pricing:1,checkout:1}},
    {_id:'v3',first_seen:new Date('2026-11-22T08:55:00Z'),source:'google',landing:'/youtube-en-partition',human:true,user_id:'c',steps:{}},
    {_id:'v4',first_seen:new Date('2026-11-23T08:00:00Z'),source:'tiktok',landing:'/',human:false,steps:{}},                 // parti tout de suite
    {_id:'v5',first_seen:new Date('2026-11-23T09:00:00Z'),source:'tiktok',landing:'/',human:true,steps:{preview:1}},           // généré sans compte
    {_id:'v6',first_seen:new Date('2026-11-24T09:00:00Z'),source:'direct',landing:'/app',human:true,user_id:'old',steps:{pricing:1}} // ancien compte : pas une inscription
  ];
  const jobsOf=new Map([['a',[{variant:'solo'}]]]);
  const userById=new Map(users.map(u=>[u._id,u]));
  const paying=u=>Boolean(u.billing&&u.billing.tier!=='free');
  return tunnel(visitors,{userById,jobsOf,paying},{channelOf,users,now:NOW});
}

test('le tunnel compte chaque personne une fois, étapes emboîtées',()=>{
  const t=scenario().all;
  assert.equal(t.landing,6);
  assert.equal(t.engaged,5);
  assert.equal(t.generated,3);
  assert.equal(t.account,3,'un ancien compte qui revient n’est pas une inscription');
  assert.equal(t.paywall,2,'le payeur a forcément vu le paywall');
  assert.equal(t.checkout,1,'seuls les clics observés sont comptés');
  assert.equal(t.checkout_unpaid,1);
  assert.equal(t.paid,1);
  assert.equal(t.generated_rate,50);
  assert.equal(t.account_rate,50);
  assert.equal(t.paywall_rate,66.7);
  assert.equal(t.preview_end,1,'aperçu écouté jusqu’au bout, mesuré à côté');
  assert.equal(t.preview_end_rate,33.3);
  assert.equal(t.paid_rate,50);
  assert.equal(t.account_without_generation,1);
  assert.equal(t.generated_without_account,1);
});

test('tunnel par source et page d’arrivée',()=>{
  const t=scenario();
  const tiktok=t.sources.find(s=>s.key==='tiktok');
  assert.equal(tiktok.landing,4);assert.equal(tiktok.paid,1);
  assert.equal(t.channels.find(c=>c.key==='organic').account,1);
  assert.deepEqual(t.landing_pages,{accueil:4,outils:1,autre:1});
  assert.equal(landingPage('/en'),'accueil');
  assert.equal(landingPage('/en/guitar-tab-generator'),'outils');
  assert.equal(landingPage('/apprendre/alternative-songsterr'),'articles');
});

test('rétention M1 / M3 des payants',()=>{
  const r=scenario().retention;
  assert.equal(r.payers,2);
  assert.equal(r.m1_cohort,1);assert.equal(r.m1_kept,0);
  assert.equal(r.m3_cohort,0);
});

test('toutes les inscriptions de la période sont dans le tunnel, même sans visite reliée',()=>{
  const users=[
    {_id:'n1',created_at:new Date('2026-11-27T23:50:00Z')}, // navigateur qui bloque le suivi : aucune visite
    {_id:'n2',created_at:new Date('2026-11-27T21:00:00Z')}, // première visite avant la période
    {_id:'n3',created_at:new Date('2026-11-27T20:00:00Z')}  // visite de la période, déjà comptée
  ];
  const visitors=[{_id:'v3',first_seen:new Date('2026-11-27T19:58:00Z'),source:'google',landing:'/',human:true,user_id:'n3',steps:{preview:1}}];
  const old={_id:'v2',first_seen:new Date('2026-11-20T10:00:00Z'),source:'google',landing:'/',user_id:'n2',steps:{pricing:1}};
  const userById=new Map(users.map(u=>[u._id,u]));
  const t=tunnel(visitors,{userById,jobsOf:new Map([['n1',[{}]]]),paying:()=>false},
    {channelOf,users,now:new Date('2026-11-28T00:00:00Z'),signups:users,visitorOf:new Map([['n2',old],['n3',visitors[0]]])});
  assert.equal(t.all.account,3);
  assert.equal(t.all.landing,3);
  assert.equal(t.all.generated,2);
  assert.equal(t.all.paywall,1);
  assert.equal(t.all.earlier,1);assert.equal(t.all.untracked,1);
  assert.equal(t.landing_pages.inconnue,1);
});

 test('deux navigateurs du même acheteur et un clic sans achat ne créent pas de clients supplémentaires',()=>{
 const users=[{_id:'a',created_at:NOW},{_id:'b',created_at:NOW},{_id:'c',created_at:NOW}];
 const visitors=['a','a','b','c'].map((id,i)=>({_id:String(i),user_id:id,first_seen:NOW,human:true,source:'youtube',steps:{pricing:1,checkout:1}}));
 const t=tunnel(visitors,{userById:new Map(users.map(u=>[u._id,u])),jobsOf:new Map(),paying:u=>u._id!=='c'},{channelOf,users,signups:users,now:NOW}).all;
 assert.equal(t.account,3);assert.equal(t.checkout,3);assert.equal(t.paid,2);assert.equal(t.checkout_unpaid,1);
 });

test('pages SEO : générations réussies, ventes et revenu par page d’arrivée exacte',()=>{
  const users=[{_id:'s1',created_at:new Date('2026-11-20T10:05:00Z')},{_id:'s2',created_at:new Date('2026-11-21T10:05:00Z')}];
  const visitors=[
    {_id:'g1',first_seen:new Date('2026-11-20T10:00:00Z'),source:'google',landing:'/en/youtube-to-sheet-music',human:true,user_id:'s1',steps:{preview:1,pricing:1}},
    {_id:'g2',first_seen:new Date('2026-11-21T10:00:00Z'),source:'google',landing:'/en/youtube-to-sheet-music',human:true,user_id:'s2',steps:{preview:1}},
    {_id:'g3',first_seen:new Date('2026-11-22T10:00:00Z'),source:'google',landing:'/apprendre/partition-ou-tablature',human:true,steps:{}},
    {_id:'t1',first_seen:new Date('2026-11-22T11:00:00Z'),source:'tiktok',landing:'/',human:true,steps:{},
      last_touch:{source:'google',landing:'/tablature-guitare',at:new Date('2026-11-24T11:00:00Z')}}
  ];
  const jobsOf=new Map([['s1',[{status:'completed'}]],['s2',[{status:'failed'}]]]);
  const songsOf=new Map([['s1',{amount:4.99}]]);
  const userById=new Map(users.map(u=>[u._id,u]));
  const t=tunnel(visitors,{userById,jobsOf,paying:u=>songsOf.has(u._id),songsOf,subscribed:()=>false},{channelOf,users,now:NOW});
  const yt=t.seo_pages.find(p=>p.page==='/en/youtube-to-sheet-music');
  assert.equal(yt.landing,2);assert.equal(yt.generated,2);assert.equal(yt.generated_ok,1,'un échec n’est pas une génération réussie');
  assert.equal(yt.paid,1);assert.equal(yt.revenue,4.99);
  assert.equal(t.seo_pages[0].page,'/en/youtube-to-sheet-music','les pages qui vendent d’abord');
  assert.equal(t.seo_pages.length,2,'seules les arrivées par un moteur');
  assert.deepEqual(t.seo_assisted.map(p=>p.page),['/tablature-guitare']);
});

test('par période : jours, semaines (lundi) et mois à l’heure de Paris, trous remplis',()=>{
  const {bucketOf}=require('../lib/tunnel');
  assert.equal(bucketOf(new Date('2026-11-22T23:30:00Z'),'day'),'2026-11-23','23 h 30 UTC = lendemain à Paris');
  assert.equal(bucketOf(new Date('2026-11-26T10:00:00Z'),'week'),'2026-11-23','jeudi 26 → semaine du lundi 23');
  assert.equal(bucketOf(new Date('2026-11-23T00:30:00Z'),'week'),'2026-11-23');
  assert.equal(bucketOf(new Date('2026-11-30T23:30:00Z'),'month'),'2026-12');
  const p=scenario().periods;
  const days=p.day.rows.map(r=>r.key);
  assert.deepEqual(days,['2026-11-20','2026-11-21','2026-11-22','2026-11-23','2026-11-24','2026-11-25','2026-11-26']);
  assert.equal(p.day.rows.find(r=>r.key==='2026-11-25').landing,0,'jour vide affiché');
  assert.equal(p.day.rows.at(-1).current,true);
  assert.deepEqual(p.week.rows.map(r=>r.key),['2026-11-16','2026-11-23']);
  assert.equal(p.week.rows[0].landing,3);
  assert.equal(p.week.rows[0].paid,1);
  assert.equal(p.month.rows.length,1);
  // Somme des périodes = total du tunnel.
  const all=scenario().all;
  for(const unit of ['day','week','month'])assert.equal(p[unit].rows.reduce((s,r)=>s+r.landing,0),all.landing);
  assert.equal(p.day.best.paid,'2026-11-20');
  assert.equal(p.day.best.account_rate,null,'pas assez de monde pour désigner un meilleur taux');
  assert.equal(p.week.best.landing,'2026-11-16','la semaine en cours est écartée');
});

test('par période : la première période coupée par la fenêtre est marquée et exclue des meilleures',()=>{
  const {periodsOf}=require('../lib/tunnel');
  const mk=(at,landing=1)=>Array.from({length:landing},()=>({at:new Date(at),account:true,paywall:true,paid:false,generated:true,engaged:true}));
  const people=[...mk('2026-09-20T10:00:00Z',30),...mk('2026-10-10T10:00:00Z',5)];
  const p=periodsOf(people,new Date('2026-11-05T10:00:00Z'),new Date('2026-09-15T10:00:00Z'));
  assert.equal(p.month.rows[0].partial,true);
  assert.equal(p.month.rows[1].partial,false);
  assert.equal(p.month.best.landing,'2026-10','septembre, entamé, ne compte pas');
  const whole=periodsOf(people,new Date('2026-11-05T10:00:00Z'),new Date('2026-08-31T23:30:00Z'));
  assert.equal(whole.month.rows[0].partial,false,'fenêtre qui commence le 1er à Paris : mois complet');
});
