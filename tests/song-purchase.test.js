'use strict';
const test=require('node:test');
const assert=require('node:assert');
const {ObjectId}=require('mongodb');
const songs=require('../lib/song-purchase.js');

// Petite base en mémoire : juste les opérateurs dont lib/song-purchase.js et lib/full-song.js ont besoin.
const get=(doc,path)=>path.split('.').reduce((value,key)=>value==null?undefined:value[key],doc);
const same=(a,b)=>a instanceof ObjectId||b instanceof ObjectId?String(a)===String(b):a instanceof Date&&b instanceof Date?+a===+b:a===b;
function matches(doc,filter){
  return Object.entries(filter).every(([key,cond])=>{
    if(key==='$or')return cond.some(part=>matches(doc,part));
    const actual=get(doc,key);
    if(cond&&typeof cond==='object'&&!(cond instanceof ObjectId)&&!(cond instanceof Date)){
      return Object.entries(cond).every(([op,value])=>{
        if(op==='$ne')return !same(actual,value);
        if(op==='$exists')return (actual!==undefined)===value;
        if(op==='$type')return typeof actual===value;
        if(op==='$gt')return actual>value;
        if(op==='$gte')return actual>=value;
        if(op==='$in')return value.some(v=>same(actual,v));
        throw new Error('op '+op);
      });
    }
    return same(actual,cond)||(cond===null&&actual===undefined);
  });
}
function apply(doc,update,inserted){
  for(const [key,value] of Object.entries(update.$set||{})){
    const parts=key.split('.');let target=doc;
    for(const part of parts.slice(0,-1))target=target[part]??={};
    target[parts.at(-1)]=value;
  }
  if(inserted)Object.assign(doc,update.$setOnInsert||{});
  for(const key of Object.keys(update.$unset||{}))delete doc[key];
  for(const [key,value] of Object.entries(update.$addToSet||{})){doc[key]??=[];if(!doc[key].includes(value))doc[key].push(value);}
}
function fakeDb(){
  const data={};
  const collection=name=>{
    const docs=data[name]??=[];
    const api={
      createIndex:async()=>null,
      findOne:async(filter={})=>docs.find(doc=>matches(doc,filter))||null,
      find:(filter={})=>{const list=docs.filter(doc=>matches(doc,filter));const c={sort:()=>c,limit:()=>c,toArray:async()=>list,next:async()=>list[0]||null};return c;},
      insertOne:async doc=>{if(doc._id&&docs.some(d=>same(d._id,doc._id)))throw Object.assign(new Error('dup'),{code:11000});docs.push({_id:new ObjectId(),...doc});},
      updateOne:async(filter,update,options={})=>{
        let doc=docs.find(item=>matches(item,filter)),inserted=false;
        if(!doc&&options.upsert){doc={};for(const [k,v] of Object.entries(filter))if(!k.startsWith('$')&&(typeof v!=='object'||v instanceof ObjectId))doc[k]=v;docs.push(doc);inserted=true;}
        if(doc)apply(doc,update,inserted);
        return {matchedCount:doc?1:0,modifiedCount:doc?1:0};
      },
      findOneAndUpdate:async(filter,update)=>{const doc=docs.find(item=>matches(item,filter));if(!doc)return null;const before=structuredClone(doc);apply(doc,update,false);return before;},
      deleteOne:async filter=>{const i=docs.findIndex(doc=>matches(doc,filter));if(i>=0)docs.splice(i,1);},
      deleteMany:async filter=>{for(let i=docs.length-1;i>=0;i--)if(matches(docs[i],filter))docs.splice(i,1);},
      countDocuments:async(filter={})=>docs.filter(doc=>matches(doc,filter)).length
    };
    return api;
  };
  return {collection,data};
}
const NOW=new Date('2026-12-08T12:00:00Z');
function setup(){
  const db=fakeDb();
  const user={_id:new ObjectId(),email:'a@b.fr'};
  db.collection('users');db.data.users.push(user);
  const preview={_id:new ObjectId(),user_id:user._id,status:'completed',preview_limit:30,title:'Coeur de Pirate',youtube_id:'abc'};
  db.collection('track_jobs');db.data.track_jobs.push(preview);
  return {db,user,preview};
}

test('test A/B : un groupe stable par compte, à peu près moitié-moitié',()=>{
  const ids=Array.from({length:2000},()=>String(new ObjectId()));
  const share=ids.filter(id=>songs.groupOf(id,0.5)==='oneshot').length/ids.length;
  assert.ok(share>0.45&&share<0.55,`part ${share}`);
  for(const id of ids.slice(0,50))assert.strictEqual(songs.groupOf(id),songs.groupOf(id));
  assert.strictEqual(songs.groupOf(ids[0],0),'control');
  assert.strictEqual(songs.groupOf(ids[0],1),'oneshot');
});

test('le groupe est enregistré une seule fois, au premier paywall vu',async()=>{
  const {db,user}=setup();
  const first=await songs.assignGroup(db,user,NOW);
  const saved=db.data.users[0].pricing_test;
  assert.strictEqual(saved.group,first);
  assert.strictEqual(saved.name,songs.TEST);
  await songs.assignGroup(db,{...user,pricing_test:saved},new Date(NOW.getTime()+86400000));
  assert.strictEqual(+db.data.users[0].pricing_test.assigned_at,+NOW,'jamais réassigné');
  assert.strictEqual(await songs.assignGroup(db,{...user,role:'admin'}),'oneshot');
});

test('paiement à 4,99 € : variant unique, en euros, lié au compte et à l’aperçu',async()=>{
  const {db,user,preview}=setup();
  user.pricing_test={name:songs.TEST,group:'oneshot',assigned_at:NOW};
  const calls=[];
  const whop=async(path,options)=>{calls.push([path,options]);
    if(path==='/checkout_configurations')return {purchase_url:'/checkout/ch_123/',variant:{id:'plan_song1'}};
    return {product:{id:'prod_tab'}};};
  const result=await songs.songCheckout(db,user,String(preview._id),{whop});
  assert.strictEqual(result.status,200);
  assert.strictEqual(result.body.url,'https://whop.com/checkout/ch_123/');
  const body=calls.find(([path])=>path==='/checkout_configurations')[1].body;
  assert.strictEqual(body.variant.billing_type,'one_time');
  assert.strictEqual(body.variant.initial_price,4.99);
  assert.strictEqual(body.variant.currency,'eur');
  assert.strictEqual(body.variant.product_id,'prod_tab');
  assert.deepStrictEqual(body.metadata,{user_id:String(user._id),kind:'song',preview_id:String(preview._id)});
  assert.deepStrictEqual(db.data.billing_settings[0].ids,['plan_song1']);
  assert.strictEqual(body.redirect_url,`https://tablurio.com/app/${preview._id}?achat=merci`);
  // La version choisie revient dans l'adresse de retour : sa suite se génère toute seule.
  await songs.songCheckout(db,user,String(preview._id),{whop,variant:'original-v1'});
  assert.strictEqual(calls.filter(([path])=>path==='/checkout_configurations').at(-1)[1].body.redirect_url,`https://tablurio.com/app/${preview._id}?achat=merci&version=original-v1`);
  await songs.songCheckout(db,user,String(preview._id),{whop,variant:'<script>'});
  assert.strictEqual(calls.filter(([path])=>path==='/checkout_configurations').at(-1)[1].body.redirect_url,`https://tablurio.com/app/${preview._id}?achat=merci`);
});

test('groupe témoin : pas d’offre à l’unité',async()=>{
  const {db,user,preview}=setup();
  user.pricing_test={name:songs.TEST,group:'control',assigned_at:NOW};
  const result=await songs.songCheckout(db,user,String(preview._id),{whop:async()=>{throw new Error('pas d’appel');}});
  assert.strictEqual(result.status,403);
  const offer=await songs.offer(db,user,String(preview._id),NOW);
  assert.strictEqual(offer.pricing_group,'control');
  assert.strictEqual(offer.song.available,false);
});

test('webhook : l’achat est enregistré, un code de 4,99 € valable 7 jours est créé, une seule fois',async()=>{
  const {db,user,preview}=setup();
  await db.collection('billing_settings').updateOne({_id:'song_variants'},{$addToSet:{ids:'plan_song1'}},{upsert:true});
  const promos=[];
  const whop=async(path,options)=>{promos.push(options.body);return {};};
  const membership={id:'mem_song',status:'completed',plan:{id:'plan_song1'},metadata:{kind:'song',user_id:String(user._id),preview_id:String(preview._id)}};
  assert.strictEqual(await songs.applySongMembership(db,membership,{whop,now:NOW}),true);
  assert.strictEqual(await songs.applySongMembership(db,membership,{whop,now:new Date(NOW.getTime()+60000)}),true);
  assert.strictEqual(promos.length,1,'un seul code');
  assert.strictEqual(promos[0].promo_type,'flat_amount');
  assert.strictEqual(promos[0].amount_off,4.99);
  assert.strictEqual(promos[0].stock,1);
  assert.deepStrictEqual(promos[0].variant_ids,songs.CREDIT_PLANS);
  const row=db.data.song_purchases[0];
  assert.strictEqual(row.active,true);
  assert.strictEqual(+row.credit_until,+NOW+7*86400000);
  assert.match(row.credit_code,/^TAB-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const credit=await songs.creditOf(db,user._id,NOW);
  assert.strictEqual(credit.code,row.credit_code);
  assert.strictEqual(await songs.creditOf(db,user._id,new Date(NOW.getTime()+8*86400000)),null,'expiré après 7 jours');
});

test('webhook : une offre que Tablurio n’a pas créée ne débloque rien',async()=>{
  const {db,user,preview}=setup();
  const membership={id:'mem_x',status:'completed',plan:{id:'plan_autre'},metadata:{kind:'song',user_id:String(user._id),preview_id:String(preview._id)}};
  assert.strictEqual(await songs.applySongMembership(db,membership,{now:NOW}),true);
  assert.strictEqual((db.data.song_purchases||[]).length,0);
  assert.strictEqual(await songs.applySongMembership(db,{id:'mem_sub',status:'active',plan:{id:'plan_IDC4CtmdcNpi7'},metadata:{}},{now:NOW}),false,'abonnement : traitement habituel');
});

test('un achat débloque UNE version ; la même version peut être relancée, pas une autre ; remboursé = plus rien',async()=>{
  const {db,user,preview}=setup();
  db.collection('song_purchases');
  db.data.song_purchases.push({_id:'mem_song',user_id:user._id,preview_id:preview._id,active:true,variant:null,paid_at:NOW});
  const first=await songs.claimSong(db,user,preview._id,'original-v1',NOW);
  assert.strictEqual(first.ok,true);
  assert.strictEqual((await songs.claimSong(db,user,preview._id,'original-v1',NOW)).ok,true,'relance de la même version');
  assert.strictEqual((await songs.claimSong(db,user,preview._id,'solo-v1',NOW)).ok,false,'autre version');
  db.data.song_purchases[0].variant=null;
  const claim=await songs.claimSong(db,user,preview._id,'solo-v1',NOW);
  await claim.release();
  assert.strictEqual(db.data.song_purchases[0].variant,null,'annulé si la création échoue');
  db.data.song_purchases[0].active=false;
  assert.strictEqual((await songs.claimSong(db,user,preview._id,'solo-v1',NOW)).ok,false);
});

test('morceau entier : sans abonnement, l’achat de cet aperçu suffit',async()=>{
  const {db,user,preview}=setup();
  db.collection('song_purchases');
  db.data.song_purchases.push({_id:'mem_song',user_id:user._id,preview_id:preview._id,active:true,variant:null,paid_at:NOW});
  const fullSong=require('../lib/full-song.js');
  // Sans clé YouTube, la durée n'est pas vérifiée : aucun appel réseau dans le test.
  delete process.env.YOUTUBE_DATA_API_KEY;
  try{
    const result=await fullSong.createFullSong(db,user,{id:String(preview._id),variant:'default'},NOW);
    assert.strictEqual(result.status,201,JSON.stringify(result.body));
    assert.strictEqual(db.data.song_purchases[0].variant,'default');
    const other=fakeDb();
    other.collection('users');other.data.users.push(user);
    other.collection('track_jobs');other.data.track_jobs.push({...preview});
    const refused=await fullSong.createFullSong(other,user,{id:String(preview._id),variant:'default'},NOW);
    assert.strictEqual(refused.status,402);
  }finally{}
});

// Aperçu d'un fichier importé (pas de YouTube) : l'audio reste stocké en morceaux dans track_audio.
function filePreview(db,user,{audio=true}={}){
  const preview={_id:new ObjectId(),user_id:user._id,status:'completed',preview_limit:30,title:'Mon fichier',extension:'mp3',size:3*1024*1024};
  db.data.track_jobs.push(preview);
  db.collection('track_audio');
  if(audio)for(const index of [0,1])db.data.track_audio.push({_id:`${preview._id}:${index}`,job_id:preview._id,data:'AAAA'+index,expires_at:new Date(Date.now()+86400000)});
  return preview;
}

test('fichier importé payé : la suite part du fichier de l’aperçu, sans le réimporter',async()=>{
  const {db,user}=setup();
  const preview=filePreview(db,user);
  db.collection('song_purchases');
  db.data.song_purchases.push({_id:'mem_song',user_id:user._id,preview_id:preview._id,active:true,variant:null,paid_at:NOW});
  const result=await require('../lib/full-song.js').createFullSong(db,user,{id:String(preview._id),variant:'default'},NOW);
  assert.strictEqual(result.status,201,JSON.stringify(result.body));
  const job=db.data.track_jobs.find(j=>String(j._id)===result.body.id);
  assert.strictEqual(job.source_kind,'file');
  assert.strictEqual(job.extension,'mp3');
  assert.strictEqual(job.size,3*1024*1024);
  assert.strictEqual(job.youtube_id,undefined);
  assert.strictEqual(job.preview_limit,undefined,'morceau entier');
  const copied=db.data.track_audio.filter(c=>String(c.job_id)===result.body.id).map(c=>[c._id,c.data]);
  assert.deepStrictEqual(copied,[[`${job._id}:0`,'AAAA0'],[`${job._id}:1`,'AAAA1']]);
});

test('lien audio direct payé : la suite repart du même lien',async()=>{
  const {db,user}=setup();
  const preview={_id:new ObjectId(),user_id:user._id,status:'completed',preview_limit:30,title:'Lien',source_url:'https://exemple.fr/son.mp3'};
  db.data.track_jobs.push(preview);
  db.collection('song_purchases');
  db.data.song_purchases.push({_id:'mem_song',user_id:user._id,preview_id:preview._id,active:true,variant:null,paid_at:NOW});
  const result=await require('../lib/full-song.js').createFullSong(db,user,{id:String(preview._id),variant:'default'},NOW);
  assert.strictEqual(result.status,201,JSON.stringify(result.body));
  assert.strictEqual(db.data.track_jobs.find(j=>String(j._id)===result.body.id).audio_url,'https://exemple.fr/son.mp3');
});

test('fichier perdu après paiement : réimporté, le nouvel aperçu est débloqué sans repayer',async()=>{
  const {db,user}=setup();
  user.pricing_test={name:songs.TEST,group:'oneshot',assigned_at:NOW};
  const lost=filePreview(db,user,{audio:false});
  db.collection('song_purchases');
  db.data.song_purchases.push({_id:'mem_song',user_id:user._id,preview_id:lost._id,active:true,variant:null,paid_at:NOW});
  const fullSong=require('../lib/full-song.js');
  const refused=await fullSong.createFullSong(db,user,{id:String(lost._id),variant:'default'},NOW);
  assert.strictEqual(refused.body.reason,'audio_gone');
  // Plus d'offre à 4,99 € sur un aperçu dont la suite ne peut plus être générée.
  assert.strictEqual((await songs.offer(db,user,String(lost._id),NOW)).song.available,false);
  const again=filePreview(db,user);
  const offer=await songs.offer(db,user,String(again._id),NOW);
  assert.strictEqual(offer.song.purchased,true,'déjà payé');
  assert.strictEqual(offer.song.available,false,'pas de second paiement');
  const checkout=await songs.songCheckout(db,user,String(again._id),{whop:async()=>{throw new Error('pas d’appel');}});
  assert.strictEqual(checkout.status,409);
  const result=await fullSong.createFullSong(db,user,{id:String(again._id),variant:'default'},NOW);
  assert.strictEqual(result.status,201,JSON.stringify(result.body));
  const row=db.data.song_purchases[0];
  assert.strictEqual(String(row.preview_id),String(again._id));
  assert.strictEqual(String(row.moved_from),String(lost._id));
  assert.strictEqual(row.variant,'default');
  // Un seul achat : un troisième aperçu n'est pas débloqué.
  const third=filePreview(db,user);
  assert.strictEqual((await fullSong.createFullSong(db,user,{id:String(third._id),variant:'default'},NOW)).status,402);
});

test('un achat dont l’aperçu a encore son audio ne passe pas sur un autre morceau',async()=>{
  const {db,user,preview}=setup();
  db.collection('song_purchases');
  db.data.song_purchases.push({_id:'mem_song',user_id:user._id,preview_id:preview._id,active:true,variant:null,paid_at:NOW});
  const other=filePreview(db,user);
  const result=await require('../lib/full-song.js').createFullSong(db,user,{id:String(other._id),variant:'default'},NOW);
  assert.strictEqual(result.status,402);
  assert.strictEqual(String(db.data.song_purchases[0].preview_id),String(preview._id));
});

test('contribution par paiement (TVA 20 %, frais 6 % + 0,30)',()=>{
  assert.strictEqual(Math.round(songs.contribution(4.99)*100)/100,3.56);
  assert.strictEqual(Math.round(songs.contribution(10)*100)/100,7.43);
  assert.strictEqual(Math.round(songs.contribution(2.99)*100)/100,2.01);
});
