'use strict';
const crypto=require('node:crypto');
const {database}=require('./mongodb');
const COOKIE='sts_session';
const DAYS=30;
function signKey(){
  const secret=process.env.AUTH_SESSION_SECRET||process.env.MONGODB_URI;
  if(!secret||secret.length<20)throw new Error('La configuration d’authentification est incomplète.');
  // Domain separation if the MongoDB secret is the only configured backend secret.
  return crypto.createHmac('sha256',secret).update('songtosheet-session-cookie-v1').digest();
}
function serialize(body){
  const text=Buffer.from(JSON.stringify(body)).toString('base64url');
  const mac=crypto.createHmac('sha256',signKey()).update(text).digest('base64url');
  return text+'.'+mac;
}
/** Reads back a value made by serialize(): the payload, or null if it was tampered with. */
function unseal(token){
  if(typeof token!=='string'||!token||token.length>2000)return null;
  const parts=token.split('.');if(parts.length!==2)return null;
  const valid=crypto.createHmac('sha256',signKey()).update(parts[0]).digest('base64url');
  const a=Buffer.from(valid),b=Buffer.from(parts[1]);
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return null;
  try{return JSON.parse(Buffer.from(parts[0],'base64url').toString());}catch(e){return null;}
}
/** Adds a Set-Cookie header without dropping the ones already set on this response. */
function addCookie(res,value){
  const current=res.getHeader?.('Set-Cookie');
  res.setHeader('Set-Cookie',[...(current?[].concat(current):[]),value]);
}
function issue(res,user,issuedAt=Date.now()){
  const value=serialize({uid:String(user._id),iat:issuedAt,exp:issuedAt+DAYS*86400000});
  addCookie(res,COOKIE+'='+value+'; Path=/; Max-Age='+(DAYS*86400)+'; HttpOnly; Secure; SameSite=Lax');
}
function clear(res){addCookie(res,COOKIE+'=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax');}
function readCookie(req,name){
  const raw=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='));
  return raw?raw.slice((name+'=').length):null;
}
const cookie=req=>readCookie(req,COOKIE);
async function authenticated(req){
  const payload=unseal(cookie(req));
  if(!payload||!Number.isFinite(payload.exp)||payload.exp<Date.now()||typeof payload.uid!=='string'||!/^[0-9a-f]{24}$/i.test(payload.uid))return null;
  const {ObjectId}=require('mongodb');
  const db=await database();
  const user=await db.collection('users').findOne({_id:new ObjectId(payload.uid)},{projection:{email:1,created_at:1,role:1,billing:1,phone:1,phone_pending:1,password_hash:1,oauth:1,profile:1,email_verified:1,seen_last_day:1,lang:1,lang_chosen:1,country:1,pricing_test:1,auth_valid_after:1}});
  if(user?.auth_valid_after&&(!Number.isFinite(payload.iat)||payload.iat<+new Date(user.auth_valid_after)))return null;
  return user;
}
function publicUser(user){
  if(!user)return null;
  const {effectiveTier}=require('./billing');
  const profile=user.profile||{};
  return {id:String(user._id),email:user.email,credits:0,role:user.role==='admin'?'admin':'user',plan:effectiveTier(user),
    phone:user.phone||null,email_verified:user.email_verified!==false,
    // Old clients must not force a phone step; phone is now optional.
    phone_pending:false,has_password:Boolean(user.password_hash),pseudo:profile.pseudo||'',bio:profile.bio||'',avatar:profile.avatar||null};
}
function json(res,status,payload){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  return res.status(status).json(payload);
}
function allowed(req){
  const origin=req.headers.origin;
  if(!origin)return true;
  try{const url=new URL(origin);return url.protocol==='https:'&&url.host===String(req.headers.host||'');}
  catch(e){return false;}
}
module.exports={issue,clear,authenticated,publicUser,json,allowed,serialize,unseal,addCookie,readCookie};
