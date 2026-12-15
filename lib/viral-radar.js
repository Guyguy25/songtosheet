'use strict';

const CACHE_TTL_MS=5*60*1000;
let cachedAt=0;
let cachedData=null;
let tokenCache={value:null,expiresAt:0};

function config(){
  const spreadsheetId=process.env.VIRAL_RADAR_SPREADSHEET_ID;
  const serviceAccount=process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if(!spreadsheetId||!serviceAccount)throw new Error('Viral Radar nécessite VIRAL_RADAR_SPREADSHEET_ID et GOOGLE_SERVICE_ACCOUNT_JSON configurés côté serveur.');
  let credentials;try{credentials=JSON.parse(serviceAccount);}catch{throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON doit contenir un JSON de compte de service valide.');}
  if(!credentials.client_email||!credentials.private_key)throw new Error('Le JSON Google doit contenir client_email et private_key.');
  return {spreadsheetId,credentials};
}
function base64url(value){return Buffer.from(value).toString('base64url');}
async function accessToken(credentials){
  if(tokenCache.value&&tokenCache.expiresAt>Date.now()+60000)return tokenCache.value;
  const now=Math.floor(Date.now()/1000);
  const header=base64url(JSON.stringify({alg:'RS256',typ:'JWT'}));
  const payload=base64url(JSON.stringify({iss:credentials.client_email,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  const unsigned=header+'.'+payload;
  const signer=require('node:crypto').createSign('RSA-SHA256');signer.update(unsigned);signer.end();
  const assertion=unsigned+'.'+signer.sign(credentials.private_key,'base64url');
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(10000)});
  const body=await response.json().catch(()=>({}));
  if(!response.ok||!body.access_token)throw new Error(`OAuth Google ${response.status}: ${body.error_description||body.error||'Échec de l’authentification'}`);
  tokenCache={value:body.access_token,expiresAt:Date.now()+Number(body.expires_in||3600)*1000};return tokenCache.value;
}
async function getValues(id,range,token){
  const url=`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`;
  const response=await fetch(url,{headers:{Accept:'application/json',Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)});
  if(!response.ok){const err=await response.json().catch(()=>({}));throw new Error(`Google Sheets API ${response.status}: ${err.error?.message||response.statusText}`);}
  return (await response.json()).values||[];
}
async function getValuesBatch(id,ranges,token){
  const query=new URLSearchParams();
  for(const range of ranges)query.append('ranges',range);
  query.set('valueRenderOption','UNFORMATTED_VALUE');
  const response=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchGet?${query}`,{headers:{Accept:'application/json',Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)});
  if(!response.ok){const err=await response.json().catch(()=>({}));throw new Error(`Google Sheets API ${response.status}: ${err.error?.message||response.statusText}`);}
  const body=await response.json();
  return (body.valueRanges||[]).map(result=>result.values||[]);
}
function rowObject(headers,row){const o={};headers.forEach((h,i)=>{if(h)o[h]=row[i]??null;});return o;}
function normalizeVideo(row){
  const g=(...keys)=>{for(const key of keys)if(row[key]!==undefined&&row[key]!==null&&row[key]!=='')return row[key];return null;};
  const id=String(g('ID')||'');if(!id)return null;
  const published=g('Publié UTC','Date UTC','Date de publication');
  const url=g('URL','Lien original')||`https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  return {id,platform:'YouTube',title:g('Titre')||'Titre indisponible',creator:g('Chaîne','Créateur')||'Créateur inconnu',url,
    publishedAt:published,views:numberOrNull(g('Vues','Vues (mesurées)')),likes:numberOrNull(g('Likes')),comments:numberOrNull(g('Commentaires')),
    format:g('Format'),heuristicScore:numberOrNull(g('Score viral heuristique /100','Score heuristique /100','Potentiel viral (score heuristique /100)')),
    category:g('Type de contenu','Famille')||null,marketingCategory:g('Catégorie')||null,reason:g('Motif de présélection','Motif ICP')||null,
    icpFit:numberOrNull(g('ICP /3','Pertinence ICP (/3, titre)','Pertinence ICP')),
    observedVelocity:numberOrNull(g('Vues/h observées (relevés ≥6 h)','Vues/h récentes','Vues/h observées')),
    acceleration:numberOrNull(g('Accélération observée (vues/h²)','Accélération')),
    comparablePeers:numberOrNull(g('Pairs comparables','Pairs')),
    measuredMultiplier:numberOrNull(g('Multiplicateur vues/h vs médiane (≥4 pairs)','Ratio vues/h vs pairs comparables (≥4)','Surperformance mesurée (×)')),
    statsAgeHours:numberOrNull(g('Fraîcheur des stats (h)','Âge relevé (h)')),
    ageHours:numberOrNull(g('Âge (h)')),
    confidence:g('Confiance','Niveau de confiance')||null,
    editorialAnalysis:g('Analyse éditoriale','Mécanisme marketing observé')||null,
    originalHook:g('Hook original vérifié','Hook original')||null,
    adaptedHook:g('Hook Tablurio','Hook adapté')||null,
    script:g('Script prêt à tourner','Script')||null,scenes:g('Scènes','Scènes à filmer')||null,
    editing:g('Montage','Visuel / montage','Instructions de montage')||null,cta:g('CTA')||null,
    thumbnail:`https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`,
    sourceRows:row};
}
function numberOrNull(value){if(value===null||value===undefined||value==='')return null;if(typeof value==='number')return Number.isFinite(value)?value:null;const s=String(value).trim();if(!/^\d+(?:\.\d+)?$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;}
async function loadRadar(force=false){
  const cacheAge=Date.now()-cachedAt;
  if(cachedData&&cacheAge<CACHE_TTL_MS&&(!force||cacheAge<30_000))return {...cachedData,cached:true};
  const {spreadsheetId,credentials}=config();
  const token=await accessToken(credentials);
  const sheets=['Execution Logs','Video Database','Daily Radar','Creators','Analyse éditoriale'];
  const escaped=s=>`'${s.replace(/'/g,"''")}'!A1:AZ5000`;
  const values=await getValuesBatch(spreadsheetId,sheets.map(escaped),token);
  const raw=Object.fromEntries(sheets.map((s,i)=>[s,values[i]]));
  const toObjects=s=>{const [h,...rows]=raw[s]||[];return rows.map(r=>rowObject(h||[],r));};
  const databaseRows=toObjects('Video Database').map(normalizeVideo).filter(Boolean);
  const database=[...new Map(databaseRows.map(video=>[video.id,video])).values()];
  const dailyRows=toObjects('Daily Radar');
  const dailyById=new Map(dailyRows.map(row=>[String(row.ID||''),row]).filter(([id])=>id));
  const editorialRows=toObjects('Analyse éditoriale');
  const editorialById=new Map(editorialRows.map(row=>[String(row.ID||''),row]).filter(([id])=>id));
  const creators=toObjects('Creators');
  const creatorById=new Map(creators.map(row=>[String(row['ID chaîne stable']||row['ID chaîne']||''),row]).filter(([id])=>id));
  const videos=database.map(base=>{
    const dailyRow=dailyById.get(base.id);
    const editorial=editorialById.get(base.id);
    const dailyVideo=dailyRow?normalizeVideo(dailyRow):{};
    const observedHook=editorial?.['Hook observé']||null;
    const verifiedHook=observedHook&&!/indisponible|indéterminé|inaccessible|paraphrase/i.test(String(observedHook))?observedHook:null;
    const creator=creatorById.get(String(base.sourceRows?.['ID chaîne']||''));
    return {...base,...dailyVideo,isPreselected:Boolean(dailyRow),creatorFollowStatus:creator?.Suivi||null,
      heuristicScore:numberOrNull(dailyRow?.['Score viral heuristique /100'])??base.heuristicScore,
      category:dailyRow?.Catégorie||base.category,
      reason:dailyRow?.['Motif de présélection']||base.reason,
      icpFit:numberOrNull(dailyRow?.['ICP /3'])??base.icpFit,
      editorialAnalysis:editorial?.['Mécanisme possible']||null,
      editorialReason:editorial?.Justification||null,
      originalHook:verifiedHook,
      observedHookNote:observedHook&&!verifiedHook?observedHook:null,
      adaptedHook:editorial?.['Hook Tablurio']||null,
      script:editorial?.['Script prêt à tourner']||null,
      scenes:editorial?.['Visuel / montage']||null,
      editing:editorial?.['Visuel / montage']||null,
      cta:editorial?.CTA||null,
      confidence:editorial?.['Niveau de preuve']||null,
      editorialStatus:editorial&&/^(validée?|approved)$/i.test(String(editorial['Statut']||editorial['Validation']||'').trim())?'validated':editorial?'analysed':'pending',
      evidenceNotes:editorial?.['Fiabilité des données']||editorial?.['Niveau de preuve']||null,
      editorialSource:editorial||null,
      sourceRows:{...base.sourceRows,...(dailyRow||{})}};
  });
  const logs=toObjects('Execution Logs');
  const latestSuccessful=logs.filter(r=>/succès|success/i.test(String(r.Statut||''))).sort((a,b)=>Date.parse(b['Horodatage UTC']||b.Horodatage||0)-Date.parse(a['Horodatage UTC']||a.Horodatage||0))[0]||null;
  const followed=creators.filter(r=>String(r['Suivi']||'').toLowerCase()==='suivre');
  const newCreators=creators.filter(r=>String(r['Suivi']||'').toLowerCase()==='candidat');
  const lastEditorialReport=editorialRows.reduce((latest,row)=>{
    const text=String(row['Statistiques vérifiées']||'');
    const match=text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2})\s*h\s*(\d{1,2})?/i);
    if(!match)return latest;
    const utcGuess=Date.UTC(Number(match[3]),Number(match[2])-1,Number(match[1]),Number(match[4]),Number(match[5]||0));
    const zone=new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Paris',timeZoneName:'shortOffset'}).formatToParts(new Date(utcGuess)).find(part=>part.type==='timeZoneName')?.value||'GMT+0';
    const offsetMatch=zone.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    const offsetMinutes=offsetMatch?(Number(offsetMatch[2])*60+Number(offsetMatch[3]||0))*(offsetMatch[1]==='-'?-1:1):0;
    const timestamp=new Date(utcGuess-offsetMinutes*60000).toISOString();
    return !latest||Date.parse(timestamp)>Date.parse(latest)?timestamp:latest;
  },null);
  const editorialValidatedCount=editorialRows.filter(r=>/^(validée?|approved)$/i.test(String(r['Statut']||r['Validation']||'').trim())).length;
  const output={videos,databaseCount:new Set(database.map(v=>v.id)).size,preselectedCount:dailyById.size,
    selectedThisCycleCount:numberOrNull(latestSuccessful?.Total),creatorsFollowed:followed.length,
    newCreatorsDiscovered:null,creatorCandidates:newCreators.length,latestSuccessful,lastEditorialReport,editorialAnalysisCount:editorialRows.length,
    editorialValidatedCount,source:'Google Sheets API',spreadsheetId,
    refreshedAt:new Date().toISOString(),cacheTtlSeconds:CACHE_TTL_MS/1000};
  cachedAt=Date.now();cachedData=output;return {...output,cached:false};
}
const STATUSES=new Set(['Nouvelle','Intéressante','À tourner','Tournée','Publiée','Ignorée']);
function safeEditorial(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const keys=['observedData','originalHook','mechanism','commercialRelevance','adaptedHook','script','scenes','timing','editing','cta','evidenceLevel','status'];
  const result={};
  for(const key of keys){
    if(value[key]===undefined)continue;
    if(typeof value[key]!=='string'||value[key].length>6000)return null;
    result[key]=value[key];
  }
  if(value.status!==undefined&&!['validated','exploratory'].includes(value.status))return null;
  if(!Object.keys(result).length)return null;
  return result;
}
async function adminHandler(req,res){
  const {authenticated,json,allowed}=require('./session');
  const {database}=require('./mongodb');
  if(req.method!=='GET'&&req.method!=='PATCH'){res.setHeader('Allow','GET, PATCH');return json(res,405,{detail:'Méthode non autorisée.'});}
  if(req.method!=='GET'&&!allowed(req))return json(res,403,{detail:'Origine non autorisée.'});
  try{
    const user=await authenticated(req);
    if(!user)return json(res,401,{detail:'Connecte-toi pour accéder au Viral Radar.'});
    if(user.role!=='admin')return json(res,403,{detail:'Accès réservé à l’administrateur.'});
    if(req.method==='GET'){
      const force=req.query?.refresh==='1';
      const radar=await loadRadar(force);
      const db=await database();
      const records=await db.collection('viral_radar_user_data').find({user_id:String(user._id)}).toArray();
      const byId=Object.fromEntries(records.map(x=>[x.video_id,{favorite:Boolean(x.favorite),status:x.status||'Nouvelle',notes:x.notes||'',linkedPost:x.linked_post||null,editorial:x.editorial||null,updatedAt:x.updated_at||null}]));
      radar.videos=radar.videos.map(v=>{
        const userData=byId[v.id]||{favorite:false,status:'Nouvelle',notes:'',linkedPost:null,editorial:null};
        const editorial=userData.editorial;
        if(!editorial)return {...v,userData};
        const verifiedHook=editorial.originalHook&&editorial.evidenceLevel==='verified'?editorial.originalHook:null;
        return {...v,observedData:editorial.observedData||v.observedData,
          editorialAnalysis:editorial.mechanism||v.editorialAnalysis,
          editorialReason:editorial.commercialRelevance||v.editorialReason,
          originalHook:verifiedHook,
          observedHookNote:editorial.originalHook&&!verifiedHook?editorial.originalHook:v.observedHookNote,
          adaptedHook:editorial.adaptedHook||v.adaptedHook,
          script:editorial.script||v.script,
          scenes:editorial.scenes||v.scenes,
          timing:editorial.timing||v.timing,
          editing:editorial.editing||v.editing,
          cta:editorial.cta||v.cta,
          confidence:editorial.evidenceLevel||v.confidence,
          editorialStatus:editorial.status||v.editorialStatus,
          editorialSource:editorial,
          editorialOrigin:'manual-import',userData};
      });
      radar.editorialAnalysisCount=radar.videos.filter(v=>v.editorialStatus!=='pending').length;
      radar.editorialValidatedCount=radar.videos.filter(v=>v.editorialStatus==='validated').length;
      res.setHeader('Cache-Control',force?'no-store':'private, max-age=60');
      return json(res,200,{radar});
    }
    const {videoId,favorite,status,notes,linkedPost,editorial}=req.body||{};
    if(typeof videoId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(videoId))return json(res,400,{detail:'Identifiant vidéo invalide.'});
    if(editorial!==undefined&&!safeEditorial(editorial))return json(res,400,{detail:'Analyse éditoriale JSON invalide ou trop longue.'});
    if(editorial!==undefined&&!(await loadRadar()).videos.some(video=>video.id===videoId))return json(res,404,{detail:'Cette vidéo ne figure plus dans les onglets sources du radar.'});
    const update={updated_at:new Date()};
    if(favorite!==undefined){if(typeof favorite!=='boolean')return json(res,400,{detail:'Favori invalide.'});update.favorite=favorite;}
    if(status!==undefined){if(!STATUSES.has(status))return json(res,400,{detail:'Statut invalide.'});update.status=status;}
    if(notes!==undefined){if(typeof notes!=='string'||notes.length>3000)return json(res,400,{detail:'Note trop longue.'});update.notes=notes;}
    if(linkedPost!==undefined){if(linkedPost!==null&&(typeof linkedPost!=='string'||linkedPost.length>500||!/^https:\/\//i.test(linkedPost)))return json(res,400,{detail:'Lien de publication invalide.'});update.linked_post=linkedPost;}
    if(editorial!==undefined)update.editorial=safeEditorial(editorial);
    const db=await database();
    const collection=db.collection('viral_radar_user_data');
    await collection.createIndex({user_id:1,video_id:1},{unique:true,name:'viral_radar_user_video_unique'});
    await collection.updateOne({user_id:String(user._id),video_id:videoId},{$set:update,$setOnInsert:{user_id:String(user._id),video_id:videoId,created_at:new Date()}},{upsert:true});
    return json(res,200,{ok:true});
  }catch(error){
    const msg=String(error?.message||'');
    if(msg.includes('VIRAL_RADAR_SPREADSHEET_ID')||msg.includes('GOOGLE_SERVICE_ACCOUNT_JSON'))return json(res,503,{detail:'Connexion Google Sheets non configurée. Le compte de service en lecture seule et l’identifiant du classeur doivent être ajoutés aux variables serveur Vercel.'});
    if(msg.includes('Google Sheets API 403'))return json(res,503,{detail:'Google Sheets refuse la lecture. Vérifie que le compte de service Vercel possède le rôle Lecteur sur ce classeur privé.'});
    if(msg.includes('Google Sheets API 404'))return json(res,503,{detail:'Le classeur ou un onglet source est introuvable. Vérifie son identifiant et les noms d’onglets.'});
    console.error('viral-radar admin API error',error);
    return json(res,503,{detail:'Viral Radar est momentanément indisponible. Réessaie dans quelques minutes.'});
  }
}
module.exports={loadRadar,normalizeVideo,numberOrNull,adminHandler};
