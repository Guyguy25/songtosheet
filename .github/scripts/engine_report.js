'use strict';
// One-off read-only report on the AI judge's scores (aggregates only, no titles or users).
const {database}=require('../../lib/mongodb');
const {PIANO_VARIANTS}=require('../../lib/track-jobs');
const {candidates}=require('../../lib/guitar-comparison');
const {engineStats}=require('../../lib/engine-stats');

const mean=a=>a.length?Math.round(10*a.reduce((x,y)=>x+y,0)/a.length)/10:null;
const pct=(a,b)=>b?Math.round(100*a/b):null;
const quantiles=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);
  const q=p=>s[Math.min(s.length-1,Math.floor(p*(s.length-1)))];return {min:s[0],p25:q(.25),median:q(.5),p75:q(.75),max:s.at(-1)};};

function analyse(jobs,scoresOf,choiceOf,criteriaOf){
  const per={},pairs={},best=[],spread=[];let withChoice=0,agree=0;
  for(const job of jobs){
    const scores=scoresOf(job);if(!scores)continue;
    const keys=Object.keys(scores);if(keys.length<2)continue;
    const values=keys.map(k=>scores[k]);const top=Math.max(...values);
    best.push(top);spread.push(top-Math.min(...values));
    const ranked=[...keys].sort((a,b)=>scores[b]-scores[a]);
    for(const k of keys){
      const row=per[k]||(per[k]={n:0,scores:[],ranks:[],gaps:[],wins:0,criteria:{}});
      row.n++;row.scores.push(scores[k]);row.ranks.push(ranked.indexOf(k)+1);row.gaps.push(top-scores[k]);
      if(scores[k]===top)row.wins++;
      const c=criteriaOf?.(job)?.[k];
      if(c)for(const [name,v] of Object.entries(c))(row.criteria[name]||(row.criteria[name]=[])).push(v);
    }
    for(const a of keys)for(const b of keys){if(a>=b)continue;const id=a+' vs '+b;
      const p=pairs[id]||(pairs[id]={songs:0,[a]:0,[b]:0,ties:0});p.songs++;
      if(scores[a]>scores[b])p[a]++;else if(scores[b]>scores[a])p[b]++;else p.ties++;}
    const choice=choiceOf(job);
    if(choice&&scores[choice]!==undefined){withChoice++;if(scores[choice]===top)agree++;}
  }
  const versions=Object.fromEntries(Object.entries(per).map(([k,r])=>[k,{songs:r.n,avg_score:mean(r.scores),
    quantiles:quantiles(r.scores),avg_rank:mean(r.ranks),avg_gap_to_best:mean(r.gaps),best_rate:pct(r.wins,r.n),
    criteria:Object.fromEntries(Object.entries(r.criteria).map(([n,v])=>[n,{avg:mean(v),q:quantiles(v)}]))}]));
  return {judged_songs:best.length,best_score_per_song:quantiles(best),avg_best:mean(best),
    avg_spread_best_minus_worst:mean(spread),user_choice_matches_ai_top:{choices:withChoice,agree,rate:pct(agree,withChoice)},
    versions,head_to_head:pairs};
}

(async()=>{
  const db=await database();
  const jobs=await db.collection('track_jobs').find({status:'completed',instrument:{$in:['piano','guitare']}},
    {projection:{instrument:1,downloads:1,engine:1,solo_engine:1,preview_limit:1,piano_recommendation:1,piano_choice:1,
      auto_recommendation:1,guitar_choice:1,created_at:1}}).sort({_id:-1}).limit(5000).toArray();
  const piano=jobs.filter(j=>j.instrument==='piano'),guitar=jobs.filter(j=>j.instrument==='guitare');
  const versionsCount={};for(const j of piano){const v=j.piano_recommendation?.version;versionsCount[v??'none']=(versionsCount[v??'none']||0)+1;}
  const report={
    generated_at:new Date().toISOString(),
    totals:{completed_piano:piano.length,completed_guitar:guitar.length,piano_judge_versions:versionsCount,
      guitar_with_scores:guitar.filter(j=>j.auto_recommendation?.scores).length,
      piano_choices:piano.filter(j=>j.piano_choice).length,guitar_choices:guitar.filter(j=>j.guitar_choice).length},
    stats_page:await engineStats(db),
    piano_v3:analyse(piano.filter(j=>j.piano_recommendation?.version===3),j=>j.piano_recommendation?.scores,
      j=>j.piano_choice,j=>j.piano_recommendation?.criteria),
    piano_all:analyse(piano,j=>j.piano_recommendation?.scores,j=>j.piano_choice),
    guitar:analyse(guitar,j=>j.auto_recommendation?.scores,j=>j.guitar_choice),
    guitar_candidates_seen:Object.fromEntries(Object.entries(guitar.reduce((m,j)=>{for(const c of candidates(j))m[c.key]=(m[c.key]||0)+1;return m;},{}))),
    piano_labels:Object.fromEntries(Object.entries(PIANO_VARIANTS).map(([k,v])=>[k,v.label])),
  };
  process.stdout.write(JSON.stringify(report,null,1));
  process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1);});
