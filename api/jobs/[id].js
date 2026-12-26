'use strict';
const {ObjectId}=require('mongodb');
const {database}=require('../../lib/mongodb');
const {authenticated,json}=require('../../lib/session');
const {method,fail}=require('../../lib/authorization');
const {serial}=require('../../lib/generations');
const {serialTrack,JOB_FIELDS,PREVIEW_SECONDS}=require('../../lib/track-jobs');
const {previewEta}=require('../../lib/track-eta');
const {purchaseOf}=require('../../lib/song-purchase');
const {effectiveTier}=require('../../lib/billing');
const {previewLocked}=require('../../lib/free-previews');
const {recommendedVariant}=require('../../lib/full-song');
module.exports=async(req,res)=>{
  if(req.method!=='GET'&&req.method!=='POST'){res.setHeader('Allow','GET, POST');return json(res,405,{detail:'Méthode non autorisée.'});}
  if(!method(req,res,req.method))return;
  const id=String(req.query?.id||'');
  if(!/^[0-9a-f]{24}$/i.test(id))return json(res,404,{detail:'Création introuvable.'});
  try{
    const user=await authenticated(req);
    if(!user)return json(res,401,{detail:'Connexion requise.'});
    const db=await database();
    const collection=db.collection('generations');
    const filter={_id:new ObjectId(id),user_id:user._id};
    let job=await collection.findOne(filter);
    if(!job&&req.method==='GET'){
      const access=user.role==='admin'?{}:{$or:[{preview_limit:PREVIEW_SECONDS},{variant:{$exists:true}}]};
      const track=await db.collection('track_jobs').findOne({...filter,...access},{projection:JOB_FIELDS});
      if(track){
        // The page is open: no « ready » email while the person is watching.
        if(['queued','processing','uploading'].includes(track.status))
          await db.collection('track_jobs').updateOne({_id:track._id},{$set:{watched_at:new Date()}}).catch(()=>null);
        // A song bought once for this preview: « Générer la suite » instead of the offers.
        const bought=track.preview_limit&&!track.variant?await purchaseOf(db,user._id,track._id):null;
        const locked=previewLocked(user,track,bought);
        // A full version inherits the active purchase of its parent preview.
        // Never grant editing from a client flag, a checkout redirect or a full job alone.
        let canEdit=false;
        if(!locked&&track.status==='completed'&&track.instrument==='guitare'){
          canEdit=effectiveTier(user)!=='free'||Boolean(bought);
          if(!canEdit&&track.variant&&track.parent_id){
            const receipt=await purchaseOf(db,user._id,track.parent_id);
            canEdit=Boolean(receipt&&(!receipt.variant||receipt.variant===track.variant));
          }
        }
        return json(res,200,{...serialTrack(track),preview_locked:locked,can_edit:canEdit,
          ...(locked?{downloads:[],unlock_variant:recommendedVariant(track)}:{}),
          eta:await previewEta(db,track),...(bought?{song_purchase:{variant:bought.variant||null}}:{})});
      }
    }
    if(!job)return json(res,404,{detail:'Création introuvable.'});
    if(req.method==='POST'){
      if(req.body?.action!=='reveal')return json(res,400,{detail:'Action invalide.'});
      await collection.updateOne(filter,{$set:{preview_revealed:true,revealed_at:new Date()}});
      job=await collection.findOne(filter);
    }
    return json(res,200,serial(job));
  }catch(e){return fail(res,e);}
};
