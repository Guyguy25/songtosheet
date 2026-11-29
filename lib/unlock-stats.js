'use strict';
/**
 * Chiffres réels affichés dans la fenêtre « Tu veux jouer la suite ? » (pré-paywall).
 * Rien d'inventé : le nombre de morceaux transcrits sur 7 jours vient de la base, et il n'est
 * montré qu'à partir d'un seuil, pour ne pas afficher un petit chiffre qui desservirait l'offre.
 */
const {freePreviewsLeft,FREE_PREVIEWS}=require('./free-previews');

const WEEK_MS=7*24*60*60*1000;
const MIN_SHOWN=20;
const CACHE_MS=10*60*1000;
let cached=null;

async function songsThisWeek(db,now=new Date()){
  if(cached&&now-cached.at<CACHE_MS)return cached.value;
  const value=await db.collection('track_jobs').countDocuments({
    status:'completed',finished_at:{$gte:new Date(now.getTime()-WEEK_MS)}
  });
  cached={at:now,value};
  return value;
}

/** GET /api/track?unlock=1 — {songs_week, previews_left, free_previews}. */
async function unlockStats(db,user,now=new Date()){
  const [week,left]=await Promise.all([
    songsThisWeek(db,now).catch(()=>0),
    freePreviewsLeft(db,user).catch(()=>null)
  ]);
  return {songs_week:week>=MIN_SHOWN?week:null,previews_left:left,free_previews:FREE_PREVIEWS};
}

function resetCache(){cached=null;}

module.exports={unlockStats,MIN_SHOWN,resetCache};
