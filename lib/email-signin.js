'use strict';
// Passwordless sign-in and sign-up. A verified mailbox is required before a user or session is created.
const crypto=require('node:crypto');
const LIFE_MS=15*60*1000, MAX_TRIES=5, HOUR=3600000;
const COOKIE='tb_email_signin';
const validEmail=value=>{
  if(typeof value!=='string')return null;
  const email=value.trim().toLowerCase();
  return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null;
};
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const challengeId=token=>/^[a-f0-9]{64}$/.test(token||'')?'signin:'+sha(token):null;
function digest(token,code){
  const key=process.env.AUTH_SESSION_SECRET||process.env.MONGODB_URI;
  if(!key||key.length<20)throw new Error('Authentication is not configured');
  return crypto.createHmac('sha256',key).update('tablurio-email-signin-v1:'+token+':'+code).digest('hex');
}

// Atomic fixed-window limiter: independent request IP and mailbox buckets, with existing TTL index.
async function hit(db,scope,value,limit,windowMs,now=new Date()){
  const bucket=Math.floor(+now/windowMs);
  const _id='signin-rate:'+scope+':'+sha(value)+':'+bucket;
  const update={$inc:{count:1},$setOnInsert:{expires_at:new Date((bucket+1)*windowMs)}};
  let doc;
  try{doc=await db.collection('rate_limits').findOneAndUpdate({_id},update,{upsert:true,returnDocument:'after'});}
  catch(e){if(e?.code!==11000)throw e;doc=await db.collection('rate_limits').findOneAndUpdate({_id},update,{returnDocument:'after'});}
  return Boolean(doc&&doc.count<=limit);
}
async function issueChallenge(db,email,now=new Date()){
  const token=crypto.randomBytes(32).toString('hex');
  const code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
  await db.collection('email_codes').insertOne({_id:challengeId(token),purpose:'signin',email,hash:digest(token,code),tries:0,
    created_at:now,expires_at:new Date(+now+LIFE_MS)});
  return {token,code};
}
// Find-and-delete is atomic: one code can never log in twice, even on parallel requests.
async function consumeChallenge(db,token,code,now=new Date()){
  const _id=challengeId(token);
  if(!_id)return {reason:'expired'};
  const codes=db.collection('email_codes');
  const active={_id,purpose:'signin',expires_at:{$gt:now},tries:{$lt:MAX_TRIES}};
  if(typeof code==='string'&&/^\d{6}$/.test(code)){
    const consumed=await codes.findOneAndDelete({...active,hash:digest(token,code)});
    if(consumed)return {email:consumed.email};
  }
  const bumped=await codes.findOneAndUpdate(active,{$inc:{tries:1}},{returnDocument:'after'});
  if(bumped)return {reason:bumped.tries>=MAX_TRIES?'locked':'wrong'};
  const existing=await codes.findOne({_id,purpose:'signin'});
  return {reason:existing&&new Date(existing.expires_at)>now&&existing.tries>=MAX_TRIES?'locked':'expired'};
}
async function discardChallenge(db,token){
  const _id=challengeId(token);if(_id)await db.collection('email_codes').deleteOne({_id,purpose:'signin'});
}

// Only called after a one-time email proof. Keep purchases, existing verified passwords, roles and provider links.
async function accountForEmail(db,email,context={},now=new Date()){
  const users=db.collection('users');
  let existing=await users.findOne({email});
  if(!existing){
    const doc={email,created_at:now,tier:'free',signup_method:'email_code',email_verified:true,email_verified_at:now,
      lang:context.lang||'fr',lang_chosen:Boolean(context.lang_chosen),...(context.country?{country:context.country}:{}),marketing_consent:false};
    try{const result=await users.insertOne(doc);return {user:{...doc,_id:result.insertedId},created:true};}
    catch(e){if(e?.code!==11000)throw e;existing=await users.findOne({email});if(!existing)throw e;}
  }
  const set={},unset={};
  if(existing.email_verified===false){
    set.email_verified=true;set.email_verified_at=now;set.auth_valid_after=now;
    // The password of an unverified legacy account may have been set by someone else.
    unset.password_hash='';
  }
  if(existing.email_verified==null){set.email_verified=true;set.email_verified_at=now;}
  if(existing.phone_pending===true)unset.phone_pending='';
  if(Object.keys(set).length||Object.keys(unset).length){
    // Compare the old verification state so a concurrent provider login cannot lose a new valid password.
    const filter={_id:existing._id,...(existing.email_verified===false?{email_verified:false}:{})};
    await users.updateOne(filter,{...(Object.keys(set).length?{$set:set}:{}),...(Object.keys(unset).length?{$unset:unset}:{})});
    existing=await users.findOne({_id:existing._id});
  }
  return {user:existing,created:false};
}
function cookie(token,age){return COOKIE+'='+token+'; Path=/api/auth/login; Max-Age='+age+'; HttpOnly; Secure; SameSite=Lax';}

async function handle(req,res,dependencies){
  // Optional dependencies make the whole request → delivery → proof → session flow testable without a live mailbox.
  const d=dependencies||{...require('./authorization'),...require('./session'),...require('./mongodb'),...require('./generations'),
    ...require('./rate-limit'),...require('./email'),...require('./codes')};
  const {method,fail,json,issue,publicUser,readCookie,addCookie,database,ensureIndexes,cleanGeneration,addGeneration,
    clientIp,sendEmail,emailEnabled,langOf,countryOf,langChosen,emailLang,CODE_MESSAGES}=d;
  if(!method(req,res,'POST'))return;
  const body=req.body||{};
  const token=readCookie(req,COOKIE);
  const lang=langOf(req),english=lang==='en';
  const msg=(fr,en)=>english?en:fr;
  try{
    if(body.action==='send'){
      const email=validEmail(body.email);
      if(!email)return json(res,400,{detail:msg('Indique une adresse email valide.','Enter a valid email address.')});
      if(!emailEnabled())return json(res,503,{detail:msg('La connexion par email est momentanément indisponible. Utilise Google ou ton mot de passe si tu en as un.','Email sign-in is temporarily unavailable. Use Google or your existing password.')});
      const db=await database();await ensureIndexes(db);
      const ip=clientIp(req);
      if(!await hit(db,'send-ip',ip,30,HOUR)||!await hit(db,'send-cooldown',email,1,30000)||!await hit(db,'send-email',email,5,HOUR))
        return json(res,429,{detail:msg('Attends un peu avant de redemander un code.','Wait a little before requesting another code.')});
      const challenge=await issueChallenge(db,email);
      const sent=await sendEmail(email,'signin',{code:challenge.code,lang:emailLang({lang,lang_chosen:langChosen(req),country:countryOf(req)})});
      if(!sent.sent){
        await discardChallenge(db,challenge.token);
        return json(res,503,{detail:msg('L’email n’a pas pu être envoyé. Réessaie dans un instant.','The email could not be sent. Please try again in a moment.')});
      }
      // Only supersede the previous browser challenge after the new message has actually been sent.
      await discardChallenge(db,token);
      addCookie(res,cookie(challenge.token,LIFE_MS/1000));
      return json(res,200,{sent:true});
    }
    if(body.action==='verify'){
      const db=await database();
      const ip=clientIp(req);
      if(!await hit(db,'verify-ip',ip,60,15*60000))
        return json(res,429,{detail:msg('Trop de tentatives. Réessaie dans 15 minutes.','Too many attempts. Try again in 15 minutes.')});
      let pending=null;
      if(body.pending_generation?.completed===true){
        try{cleanGeneration(body.pending_generation);pending=body.pending_generation;}catch{}
      }
      const result=await consumeChallenge(db,token,body.code);
      if(!result.email){
        const messages={wrong:'That code is incorrect. Check your email.',expired:'That code has expired. Request a new one.',locked:'Too many attempts. Request a new code.'};
        return json(res,400,{detail:english?messages[result.reason]:CODE_MESSAGES[result.reason],reason:result.reason});
      }
      await ensureIndexes(db);
      const account=await accountForEmail(db,result.email,{lang,lang_chosen:langChosen(req),country:countryOf(req)});
      // Session issuance never depends on saving a legacy demo; real guest tracks are claimed with the guest cookie afterwards.
      let pendingSaved=false;
      if(pending){try{await addGeneration(db,String(account.user._id),pending);pendingSaved=true;}catch(e){console.error('signin pending generation',e?.code||'failed');}}
      addCookie(res,cookie('',0));issue(res,account.user);
      return json(res,200,{user:publicUser(account.user),created:account.created,pending_saved:pendingSaved});
    }
    return json(res,400,{detail:msg('Action invalide.','Invalid action.')});
  }catch(e){console.error('email-signin',e?.code||e?.name||'failed');return fail(res,e);}
}
module.exports={handle,validEmail,hit,issueChallenge,consumeChallenge,discardChallenge,accountForEmail,challengeId};
