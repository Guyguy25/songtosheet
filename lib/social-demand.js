'use strict';
const {randomUUID}=require('node:crypto');
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const dayOf=date=>dayFormat.format(date);
// Deux suivis dans la même collection : liens refusés (TikTok, Instagram) et liens convertis via YouTube (Deezer, Spotify).
const GROUPS={
  social:{platforms:['TikTok','Instagram'],launch:'2026-12-29'},
  streaming:{platforms:['Deezer','Spotify'],launch:'2026-12-31'}
};
const PLATFORMS=new Set(Object.values(GROUPS).flatMap(g=>g.platforms));

async function record(db,req,visitor,platform,user,now){
  if(!PLATFORMS.has(platform))return {status:400};
  if(user?.role==='admin')return {status:204};
  const country=String(req.headers['x-vercel-ip-country']||'').toUpperCase();
  // ISO prefix keeps time range queries on the built-in _id index.
  await db.collection('social_import_errors').insertOne({
    _id:now.toISOString()+'_'+randomUUID(),day:dayOf(now),visitor,platform,...(user?._id?{user_id:user._id}:{}),
    country:/^[A-Z]{2}$/.test(country)?country:'??'
  });
  return {status:204};
}

function bucket(platforms){
  return {all:new Set(),by:new Map(platforms.map(p=>[p,new Set()])),attempts:0};
}
function add(b,e){
  b.all.add(e.visitor);
  b.by.get(e.platform).add(e.visitor);
  b.attempts++;
}
function counts(b){
  return {unique:b.all.size,...Object.fromEntries([...b.by].map(([p,s])=>[p.toLowerCase(),s.size])),attempts:b.attempts};
}
function byCountry(map){
  return [...map].map(([country,b])=>({country,...counts(b)})).sort((a,b)=>b.unique-a.unique||b.attempts-a.attempts);
}
function get(map,key,platforms){
  if(!map.has(key))map.set(key,bucket(platforms));
  return map.get(key);
}
async function report(db,days,now=new Date(),group='social'){
  const {platforms,launch}=GROUPS[group];
  const start=new Date(now-days*86400000);
  const total=bucket(platforms),daily=new Map(),countries=new Map(),firstSeen=new Map();
  const first=dayOf(start),last=dayOf(now);
  for(let d=first<launch?launch:first;d<=last;d=new Date(Date.parse(d)+86400000).toISOString().slice(0,10)){
    daily.set(d,{...bucket(platforms),countries:new Map()});
  }
  const events=db.collection('social_import_errors').find(
    {_id:{$gte:start.toISOString(),$lt:new Date(+now+1).toISOString()},platform:{$in:platforms}},
    {projection:{day:1,visitor:1,platform:1,country:1}});
  for await(const e of events){
    const row=daily.get(e.day);
    if(!row||!platforms.includes(e.platform))continue;
    const at=String(e._id).slice(0,24);
    if(!firstSeen.has(e.visitor)||at<firstSeen.get(e.visitor))firstSeen.set(e.visitor,at);
    add(total,e);
    add(row,e);
    add(get(countries,e.country,platforms),e);
    add(get(row.countries,e.country,platforms),e);
  }
  // first_at : premier essai de chaque personne sur la période (pastilles « + » du menu admin).
  return {...counts(total),first_at:[...firstSeen.values()],countries:byCountry(countries),
    daily:[...daily].reverse().map(([day,b])=>({day,...counts(b),countries:byCountry(b.countries)}))};
}
module.exports={record,report};
