'use strict';

const key=value=>value.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const placeholder=/^(?:sans titre|untitled|audio importé|(?:vidéo |morceau )?(?:youtube|deezer|spotify|soundcloud|apple music))$/i;
function identify(job){
  const raw=String(job.title||'').trim().replace(/\.(mp3|wav|flac|m4a|ogg|aac|mp4)$/i,'');
  const label=raw.replace(/\s*[(\[]\s*(?:official\s+)?(?:music video|video(?:clip)?|audio|lyrics?(?: video)?|visuali[sz]er|clip officiel|hd|4k)\s*[)\]]/gi,'').trim();
  if(!label||placeholder.test(label))return null;
  const channel=String(job.youtube_channel||'').trim();
  const topic=channel.replace(/\s+-\s+Topic$/i,'');
  let artist=topic!==channel?topic:'', title=label;
  const parts=label.split(/\s+[-–—]\s+/);
  if(parts.length===2&&parts.every(Boolean)){
    const reverse=channel&&key(parts[1])===key(topic);
    const candidate=parts[reverse?1:0];
    if((!artist||key(artist)===key(candidate))&&candidate.length<=80&&!/^(?:cover|tutorial|guitar lesson|tuto|lyrics|playlist)\b/i.test(candidate)){
      artist=candidate;
      title=parts[reverse?0:1];
    }
  }
  return {artist,title};
}

function musicStats(jobs){
  const songs=new Map(),artists=new Map();
  let total=0,named=0,attributed=0;
  function add(map,id,label,artist,job){
    if(!map.has(id))map.set(id,{label,artist,count:0,accounts:new Set(),guests:0});
    const row=map.get(id);
    row.count++;
    if(job.guest_expires_at||!job.user_id)row.guests++;
    else row.accounts.add(String(job.user_id));
  }
  for(const job of jobs){
    if(job.status!=='completed'||job.variant||job.parent_id)continue;
    total++;
    const info=identify(job);
    if(!info)continue;
    named++;
    const {artist,title}=info;
    const artistKey=key(artist);
    const id=JSON.stringify([artistKey,key(title),artist?'':job.youtube_id||'']);
    add(songs,id,title,artist,job);
    if(artist){
      attributed++;
      add(artists,artistKey,artist,'',job);
    }
  }
  function top(map){
    return [...map.values()].map(row=>({...row,accounts:row.accounts.size}))
      .sort((a,b)=>b.count-a.count||b.accounts-a.accounts||a.label.localeCompare(b.label,'fr')).slice(0,10);
  }
  return {total,named,attributed,shared:[...songs.values()].filter(r=>r.accounts.size>=2).length,
    songs:top(songs),artists:top(artists)};
}
module.exports={musicStats};
