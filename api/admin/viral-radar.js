'use strict';
const {authenticated,json}=require('../../lib/session');
const {database}=require('../../lib/mongodb');
const {loadRadar}=require('../../lib/viral-radar');
const STATUSES=new Set(['Nouvelle','Intéressante','À tourner','Tournée','Publiée','Ignorée']);
function validId(id){return typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id);}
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
module.exports=async(req,res)=>{
  if(req.method!=='GET'&&req.method!=='PATCH'){res.setHeader('Allow','GET, PATCH');return json(res,405,{detail:'Méthode non autorisée.'});} if(req.method!=='GET'&&!require('../../lib/session').allowed(req))return json(res,403,{detail:'Origine non autorisée.'});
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
        return {...v,
          observedData:editorial.observedData||v.observedData,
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
    if(req.method==='PATCH'){
      const {videoId,favorite,status,notes,linkedPost,editorial}=req.body||{};
      if(!validId(videoId))return json(res,400,{detail:'Identifiant vidéo invalide.'});
      if(editorial!==undefined){const cleaned=safeEditorial(editorial);if(!cleaned)return json(res,400,{detail:'Analyse éditoriale JSON invalide ou trop longue.'});}
      if(editorial!==undefined&&!(await loadRadar()).videos.some(video=>video.id===videoId))return json(res,404,{detail:'Cette vidéo ne figure plus dans les onglets sources du radar.'});
      const update={updated_at:new Date()};
      if(favorite!==undefined){if(typeof favorite!=='boolean')return json(res,400,{detail:'Favori invalide.'});update.favorite=favorite;}
      if(status!==undefined){if(!STATUSES.has(status))return json(res,400,{detail:'Statut invalide.'});update.status=status;}
      if(notes!==undefined){if(typeof notes!=='string'||notes.length>3000)return json(res,400,{detail:'Note trop longue.'});update.notes=notes;}
      if(linkedPost!==undefined){if(linkedPost!==null&&(typeof linkedPost!=='string'||linkedPost.length>500||!/^https:\/\//i.test(linkedPost)))return json(res,400,{detail:'Lien de publication invalide.'});update.linked_post=linkedPost;}
      if(editorial!==undefined)update.editorial=safeEditorial(editorial);
      const db=await database();
      const radarCollection=db.collection('viral_radar_user_data');
      await radarCollection.createIndex({user_id:1,video_id:1},{unique:true,name:'viral_radar_user_video_unique'});
      await radarCollection.updateOne({user_id:String(user._id),video_id:videoId},{$set:update,$setOnInsert:{user_id:String(user._id),video_id:videoId,created_at:new Date()}},{upsert:true});
      return json(res,200,{ok:true});
    }
    return json(res,405,{detail:'Méthode non autorisée.'});
  }catch(error){
    const msg=String(error?.message||'');
    if(msg.includes('VIRAL_RADAR_SPREADSHEET_ID')||msg.includes('GOOGLE_SERVICE_ACCOUNT_JSON'))return json(res,503,{detail:'Connexion Google Sheets non configurée. Le compte de service en lecture seule et l’identifiant du classeur doivent être ajoutés aux variables serveur Vercel.'});
    if(msg.includes('Google Sheets API 403'))return json(res,503,{detail:'Google Sheets refuse la lecture. Vérifie que le compte de service Vercel possède le rôle Lecteur sur ce classeur privé.'});
    if(msg.includes('Google Sheets API 404'))return json(res,503,{detail:'Le classeur ou un onglet source est introuvable. Vérifie son identifiant et les noms d’onglets.'});
    console.error('viral-radar admin API error',error);
    return json(res,503,{detail:'Viral Radar est momentanément indisponible. Réessaie dans quelques minutes.'});
  }
};
