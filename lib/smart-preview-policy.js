'use strict';
// Smart preview is public, for authenticated users and pre-signup guest sessions.
// A zero environment value is an emergency kill switch.
function smartIntroEnabled(user,excerpt,direct,env=process.env){
  return Boolean(user)&&env.TRACK_SMART_INTRO!=='0'&&!direct&&
    excerpt?.auto_intro===true&&excerpt.start_ms===0&&excerpt.end_ms===30000;
}
module.exports={smartIntroEnabled};
