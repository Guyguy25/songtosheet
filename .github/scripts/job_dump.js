'use strict';
// One-off read-only dump of the latest admin piano previews (scores, MIDI of each version, voice).
const {database}=require('../../lib/mongodb');
(async()=>{
  const db=await database();
  const admins=(await db.collection('users').find({role:'admin'},{projection:{_id:1}}).toArray()).map(u=>u._id);
  const jobs=await db.collection('track_jobs').find({instrument:'piano',status:'completed',user_id:{$in:admins},
    'piano_recommendation.version':4},{projection:{title:1,created_at:1,piano_recommendation:1,downloads:1,exports:1,excerpt:1,source_content:1}})
    .sort({_id:-1}).limit(6).toArray();
  const keep=/^(piano\w*mid|vocals)$/;
  const out=jobs.map(j=>({id:String(j._id),title:j.title,created_at:j.created_at,excerpt:j.excerpt,source:j.source_content,
    recommendation:j.piano_recommendation,files:Object.fromEntries(Object.entries(j.exports||{}).filter(([k])=>keep.test(k)))}));
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1);});
