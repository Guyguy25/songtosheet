'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const radarModule=require('../lib/viral-radar');

test('video normalization preserves missing values and measured growth separately from heuristic score',()=>{
  const video=radarModule.normalizeVideo({
    ID:'video_123',Titre:'Guitar riff with tabs',Chaîne:'Test creator',URL:'https://youtube.com/watch?v=video_123',
    Vues:0,Likes:null,Commentaires:'',
    'Score viral heuristique /100':72,
    'Vues/h observées (relevés ≥6 h)':18.5,
    'Accélération observée (vues/h²)':2.25,
    'Pairs comparables':6,
    'Multiplicateur vues/h vs médiane (≥4 pairs)':1.8
  });
  assert.equal(video.views,0);
  assert.equal(video.likes,null);
  assert.equal(video.comments,null);
  assert.equal(video.heuristicScore,72);
  assert.equal(video.observedVelocity,18.5);
  assert.equal(video.acceleration,2.25);
  assert.equal(video.measuredMultiplier,1.8);
});

test('service reads the five real source-tab shapes in one batch and joins videos by ID',async()=>{
  const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
  const originalFetch=global.fetch;
  process.env.VIRAL_RADAR_SPREADSHEET_ID='sheet-test';
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:'radar-test@example.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})});
  global.fetch=async(url,options={})=>{
    if(String(url).includes('oauth2.googleapis.com/token'))return new Response(JSON.stringify({access_token:'test-token',expires_in:3600}),{status:200,headers:{'content-type':'application/json'}});
    const query=new URL(String(url)).searchParams;
    const ranges=query.getAll('ranges');
    assert.equal(ranges.length,5);
    const byName={
      'Execution Logs':[['Horodatage UTC','Statut','Total','Détail'],['2026-12-15T16:44:55.955Z','Succès',93,'[]']],
      'Video Database':[['ID','Publié UTC','Chaîne','Titre','URL','Durée (s)','Vues','Likes','Commentaires','Relevé UTC','Format','Source','Requête découverte','Description vidéo','Description chaîne','Catégorie marketing','ID chaîne'],['video_123','2026-12-15T10:00:00Z','Test creator','Guitar riff with tabs','https://youtube.com/watch?v=video_123',20,1200,12,3,'2026-12-15T16:00:00Z','short','youtube_data_api_v3','','A riff tutorial','','','channel_1']],
      'Daily Radar':[['ID','Publié UTC','Chaîne','Titre','URL','Vues','Likes','Commentaires','Format','Score viral heuristique /100','Catégorie','Motif de présélection','ICP /3','Âge (h)','Vues/h observées (relevés ≥6 h)','Accélération observée (vues/h²)','Pairs comparables','Multiplicateur vues/h vs médiane (≥4 pairs)','Tranche âge','Fraîcheur des stats (h)'],['video_123','2026-12-15T10:00:00Z','Test creator','Guitar riff with tabs','https://youtube.com/watch?v=video_123',1200,12,3,'short',72,'B','riff and tabs',3,6,18.5,2.25,6,1.8,'0–72 h',0]],
      'Creators':[['Chaîne','Handle','Plateforme','Suivi','ID chaîne stable','Vidéo source','Motif ICP','Recherche'],['Test creator','','YouTube','Suivre','channel_1','','','']],
      'Analyse éditoriale':[['ID','Lien original','Statistiques vérifiées','Justification','Hook observé','Mécanisme possible','Hook Tablurio','Script prêt à tourner','Visuel / montage','CTA','Niveau de preuve','Viralité potentielle (heuristique)','Surperformance mesurée (cohorte)','Pertinence ICP (/3)','Potentiel de conversion (inférence)','Facilité de reproduction (à valider)','Fiabilité des données'],['video_123','https://youtube.com/watch?v=video_123','1200 vues','Relevant','Exact quoted hook','Open loop','Hook adapt','0–2s demonstration','Split screen','Try Tablurio','verified',72,1.8,3,'medium','easy','source checked']]
    };
    const valueRanges=ranges.map(range=>{
      const name=decodeURIComponent(range.split('!')[0]).replace(/^'|'$/g,'').replace(/''/g,"'");
      return {range,values:byName[name]||[]};
    });
    return new Response(JSON.stringify({valueRanges}),{status:200,headers:{'content-type':'application/json'}});
  };
  try{
    const result=await radarModule.loadRadar(true);
    assert.equal(result.selectedThisCycleCount,93);
    assert.equal(result.preselectedCount,1);
    assert.equal(result.databaseCount,1);
    assert.equal(result.creatorsFollowed,1);
    assert.equal(result.editorialAnalysisCount,1);
    assert.equal(result.videos[0].isPreselected,true);
    assert.equal(result.videos[0].measuredMultiplier,1.8);
    assert.equal(result.videos[0].observedVelocity,18.5);
    assert.equal(result.videos[0].originalHook,'Exact quoted hook');
    assert.equal(result.videos[0].script,'0–2s demonstration');
  }finally{
    global.fetch=originalFetch;
    delete process.env.VIRAL_RADAR_SPREADSHEET_ID;
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  }
});

test('admin API rejects regular users and stores workflow data for admins',async()=>{
  const sessionPath=require.resolve('../lib/session');
  const mongoPath=require.resolve('../lib/mongodb');
  const apiPath=require.resolve('../lib/viral-radar');
  let user={_id:'user-1',role:'user'};
  const stored=[];
  const sessionExports={authenticated:async()=>user,allowed:()=>true,json:(res,status,payload)=>res.status(status).json(payload)};
  const collection={
    createIndex:async()=>{},
    updateOne:async(filter,update,options)=>stored.push({filter,update,options})
  };
  require.cache[sessionPath]={id:sessionPath,filename:sessionPath,loaded:true,exports:sessionExports};
  require.cache[mongoPath]={id:mongoPath,filename:mongoPath,loaded:true,exports:{database:async()=>({collection:()=>collection})}};
  const handler=radarModule.adminHandler;
  const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
  try{
    let res=response();
    await handler({method:'GET',headers:{}},res);
    assert.equal(res.code,403);
    user={_id:'admin-1',role:'admin'};
    res=response();
    await handler({method:'PATCH',headers:{},body:{videoId:'video_123',favorite:true,status:'À tourner',notes:'Test note',linkedPost:'https://example.com/post'}},res);
    assert.equal(res.code,200);
    assert.equal(stored.length,1);
    assert.equal(stored[0].filter.user_id,'admin-1');
    assert.equal(stored[0].filter.video_id,'video_123');
    assert.equal(stored[0].update.$set.favorite,true);
    assert.equal(stored[0].update.$set.status,'À tourner');
    assert.equal(stored[0].update.$set.linked_post,'https://example.com/post');
    res=response();
    await handler({method:'PATCH',headers:{},body:{videoId:'video_123',editorial:{status:'exploratory',observedData:'1200 vues',originalHook:'',mechanism:'Démo avant/après',evidenceLevel:'exploratory',script:'Scène 1'}}},res);
    assert.equal(res.code,200);
    assert.equal(stored.length,2);
    assert.equal(stored[1].update.$set.editorial.status,'exploratory');
    assert.equal(stored[1].update.$set.editorial.mechanism,'Démo avant/après');
  }finally{
    delete require.cache[sessionPath];
    delete require.cache[mongoPath];
  }
});

