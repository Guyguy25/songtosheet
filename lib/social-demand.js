'use strict';
const {randomUUID}=require('node:crypto');
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const dayOf=date=>dayFormat.format(date);
const launch='2026-12-29';

async function record(db,req,visitor,platform,user,now){
  if(platform!=='TikTok'&&platform!=='Instagram')return {status:400};
  if(user?.role==='admin')return {status:204};
  const country=String(req.headers['x-vercel-ip-country']||'').toUpperCase();
  // ISO prefix keeps time range queries on the built-in _id index.
  await db.collection('social_import_errors').insertOne({
    _id:now.toISOString()+'_'+randomUUID(),day:dayOf(now),visitor,platform,...(user?._id?{user_id:user._id}:{}),
    country:/^[A-Z]{2}$/.test(country)?country:'??'
  });
  return {status:204};
}

function bucket(){
  return {all:new Set(),TikTok:new Set(),Instagram:new Set(),attempts:0};
}
function add(b,e){
  b.all.add(e.visitor);
  b[e.platform].add(e.visitor);
  b.attempts++;
}
function counts(b){
  return {unique:b.all.size,tiktok:b.TikTok.size,instagram:b.Instagram.size,attempts:b.attempts};
}
function byCountry(map){
  return [...map].map(([country,b])=>({country,...counts(b)})).sort((a,b)=>b.unique-a.unique||b.attempts-a.attempts);
}
function get(map,key){
  if(!map.has(key))map.set(key,bucket());
  return map.get(key);
}
async function report(db,days,now=new Date()){
  const start=new Date(now-days*86400000);
  const total=bucket(),daily=new Map(),countries=new Map();
  const first=dayOf(start),last=dayOf(now);
  for(let d=first<launch?launch:first;d<=last;d=new Date(Date.parse(d)+86400000).toISOString().slice(0,10)){
    daily.set(d,{...bucket(),countries:new Map()});
  }
  const events=db.collection('social_import_errors').find(
    {_id:{$gte:start.toISOString(),$lt:new Date(+now+1).toISOString()}},
    {projection:{_id:0,day:1,visitor:1,platform:1,country:1}});
  for await(const e of events){
    const row=daily.get(e.day);
    if(!row||!['TikTok','Instagram'].includes(e.platform))continue;
    add(total,e);
    add(row,e);
    add(get(countries,e.country),e);
    add(get(row.countries,e.country),e);
  }
  return {...counts(total),countries:byCountry(countries),
    daily:[...daily].reverse().map(([day,b])=>({day,...counts(b),countries:byCountry(b.countries)}))};
}
module.exports={record,report};
