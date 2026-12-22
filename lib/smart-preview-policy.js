'use strict';
// A server-side pilot, never enabled for ordinary users by a client parameter.
// A zero environment value is an emergency kill switch.
function adminSmartIntro(user,excerpt,direct,env=process.env){
  return env.TRACK_SMART_INTRO!=='0'&&user?.role==='admin'&&!direct&&
    excerpt?.auto_intro===true&&excerpt.start_ms===0&&excerpt.end_ms===30000;
}
module.exports={adminSmartIntro};
