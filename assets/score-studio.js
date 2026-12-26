(() => {
  'use strict';
  const t=(fr,en)=>document.documentElement.lang.startsWith('en')?en:fr;
  function el(parent,tag,cls,label){
    const node=document.createElement(tag);
    node.className=cls;
    if(label)node.textContent=label;
    if(tag==='button')node.type='button';
    parent.append(node);return node;
  }
  // Both parts come from the same authorized XML. No second transcription.
  function notation(doc,view){
    const xml=doc.cloneNode(true),part=xml.querySelector('part'),def=xml.querySelector('score-part');
    if(view!=='tab'){
      if(view==='both'){
        const tab=part.cloneNode(true),copy=def.cloneNode(true);
        tab.id=copy.id='TabCopy';
        copy.querySelector('part-name').textContent='TAB';
        tab.querySelectorAll('direction,harmony').forEach(n=>n.remove());
        def.after(copy);part.after(tab);
      }
      part.querySelectorAll('staff-details,technical').forEach(n=>n.remove());
      for(const clef of part.querySelectorAll('clef')){
        clef.replaceChildren();
        el(clef,'sign','','G');el(clef,'line','','2');el(clef,'clef-octave-change','','-1');
      }
    }
    return new XMLSerializer().serializeToString(xml);
  }

  function video(bar,job,signal,clock,canSwitch,mute){
    if(!/^[a-zA-Z0-9_-]{11}$/.test(job.video_id||'')||job.preview_locked)return;
    const toggle=el(bar,'button','ts-video','YouTube');
    toggle.title=t('Afficher la vidéo YouTube','Show YouTube video');
    toggle.setAttribute('aria-label',toggle.title);
    toggle.setAttribute('aria-expanded','false');
    let close;
    toggle.onclick=()=>{
      if(close)return close();
      const panel=el(document.body,'section','ts-mini');
      const head=el(panel,'div','ts-head');
      const link=el(head,'a','',t('Voir sur YouTube ↗','Open YouTube ↗'));
      link.href='https://www.youtube.com/watch?v='+job.video_id+'&t='+Math.floor(job.video_offset||0);
      link.target='_blank';link.rel='noopener';
      const audio=canSwitch?el(head,'button','',t('Son original','Original audio')):null;
      if(audio)audio.disabled=true;
      const reduce=el(head,'button','','−');
      reduce.setAttribute('aria-label',t('Réduire','Minimize'));
      const slot=el(panel,'div','ts-frame'),mount=el(slot,'div','');
      const status=el(panel,'small','',t('Connexion à YouTube…','Connecting to YouTube…'));
      let player,ready=false,original=false,busy=false,previous=false,rate=1,failed=false;
      toggle.setAttribute('aria-expanded','true');
      function restore(){
        if(!original)return;
        original=false;mute(false);player?.mute?.();
        audio.textContent=t('Son original','Original audio');
      }
      function fail(){
        restore();failed=true;ready=false;
        if(audio)audio.disabled=true;
        status.textContent=t('Vidéo indisponible ici. Utilise le lien ci-dessus.','Video unavailable here. Use the link above.');
      }
      function sync(force=false){
        if(!panel.isConnected||!bar.getClientRects().length||bar.closest('.is-picking')||document.querySelector('dialog[open]'))return close?.();
        if(!ready||failed)return;
        const c=clock(),pos=c.pos+(job.video_offset||0);
        if(force||previous!==c.playing||Math.abs(player.getCurrentTime()-pos)>.55){
          player.seekTo(pos,true);
          if(c.playing)player.playVideo();else player.pauseVideo();
        }
        if(!c.playing&&player.getPlayerState()===1)player.pauseVideo();
        if(c.playing&&player.getPlayerState()===2)player.playVideo();
        if(c.rate!==rate){rate=c.rate;player.setPlaybackRate(rate)}
        previous=c.playing;
        if(original&&c.playing)mute(player.getPlayerState()===1&&!player.isMuted());
      }
      function load(){
        if(failed||!panel.isConnected)return;
        if(window.YT?.Player&&!busy){
          busy=true;
          player=new YT.Player(mount,{videoId:job.video_id,playerVars:{playsinline:1,origin:location.origin},events:{
            onReady:()=>{
              if(!panel.isConnected||failed)return;
              ready=true;player.mute();if(audio)audio.disabled=false;
              status.textContent=t('Lecture liée à la partition','Synced to sheet music');sync(true);
            },onError:fail
          }});
        }
      }
      if(!window.YT?.Player&&!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
        const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';document.head.append(script);
      }
      const poll=setInterval(()=>{try{if(!busy)load();sync()}catch{fail()}},220);
      const timeout=setTimeout(()=>{if(!ready)fail()},12500);
      close=()=>{
        clearInterval(poll);clearTimeout(timeout);restore();
        player?.destroy?.();panel.remove();close=null;toggle.setAttribute('aria-expanded','false');
      };
      reduce.onclick=close;
      if(audio)audio.onclick=()=>{
        if(original)return restore();
        original=true;player.unMute();audio.textContent=t('Transcription','Transcription');
        sync(true);
      };
      try{load()}catch{fail()}
    };
    signal.addEventListener('abort',()=>close?.(),{once:true});
  }

  function attach({root,job,signal,clock,mute,redraw,seek,pause,tabNotes,getAudio,hit,canSwitch}){
    const bar=document.createElement('div');bar.className='ts-bar';
    root.querySelector('.sp-sheet').before(bar);
    const meta=el(bar,'div','ts-meta');
    const title=el(meta,'strong','',job.title||job.source_name||'Tablurio');
    title.title=title.textContent;
    const detail=el(meta,'small','');
    const controls=el(bar,'div','ts-tools');
    const views=el(controls,'div','ts-views');
    let view=matchMedia('(min-width: 900px)').matches?'both':'tab';
    let doc,raw,rows=[],choice=0,changes={},history=[],mapped=[],track,cacheKey;
    const labels={tab:t('Tablature','Tab'),score:t('Solfège','Sheet'),both:t('Les deux','Both')};
    const edit=el(controls,'button','ts-edit',t('Éditer','Edit'));
    const allowed=job.can_edit===true;
    if(!allowed){
      edit.setAttribute('aria-haspopup','dialog');
      edit.title=t('Débloquer l’édition des notes','Unlock note editing');
    }
    const editor=document.createElement('div');editor.className='ts-editor';editor.hidden=true;
    if(allowed)bar.after(editor);
    else root.querySelector('.sp-sheet').style.overflowX='auto';
    const prev=el(editor,'button','','‹'),select=el(editor,'select',''),next=el(editor,'button','','›');
    select.setAttribute('aria-label',t('Note à corriger','Note to edit'));
    prev.title=t('Note précédente','Previous note');next.title=t('Note suivante','Next note');
    const label=el(editor,'label','',t('Case ','Fret ')),fret=el(label,'input','');
    fret.type='number';fret.required=true;fret.min=0;fret.max=24;fret.step=1;
    const apply=el(editor,'button','ts-apply',t('Appliquer','Apply'));
    const undo=el(editor,'button','',t('Annuler','Undo'));
    const reset=el(editor,'button','',t('Réinitialiser','Reset'));
    const hint=el(editor,'small','');hint.setAttribute('role','status');
    function update(){
      for(const b of views.children)b.setAttribute('aria-pressed',String(view===b.dataset.mode));
      if(allowed)edit.setAttribute('aria-pressed',String(!editor.hidden));
      edit.textContent=editor.hidden?t('Éditer','Edit')+(Object.keys(changes).length?' •':''):t('Terminer','Done');
    }
    for(const [mode,label] of Object.entries(labels)){
      const button=el(views,'button','',label);button.dataset.mode=mode;
      button.onclick=()=>{view=mode;update();redraw()};
    }
    views.hidden=edit.hidden=true;
    video(controls,job,signal,clock,canSwitch,mute);
    const engraving=root.querySelector('.sp-engraving');
    function move(index,jump=true){
      choice=Math.max(0,Math.min(rows.length-1,index));
      const row=rows[choice];if(!row)return;
      const start=Math.max(0,choice-40);
      select.replaceChildren();
      rows.slice(start,choice+41).forEach(({measure,string,base},k)=>{
        const id=k+start;
        select.add(new Option(t('Mes. ','Bar ')+measure+' · '+t('corde ','string ')+string+' · '+(changes[id]??base),id));
      });
      select.value=String(choice);fret.value=changes[choice]??row.base;
      prev.disabled=!choice;next.disabled=choice===rows.length-1;undo.disabled=!history.length;
      reset.disabled=!Object.keys(changes).length;
      if(jump){pause();seek(row.time)}
    }
    function nearest(time){
      let idx=0;
      rows.forEach((row,i)=>{if(Math.abs(row.time-time)<Math.abs(rows[idx].time-time))idx=i});
      move(idx);
    }
    edit.onclick=()=>{
      if(!allowed){
        const variant=root.querySelector('.sp-lock-cta')?.dataset.variant;
        if(variant)edit.dataset.variant=variant;
        window.TablurioUnlockEditor?.(edit,job.id);
        return;
      }
      editor.hidden=!editor.hidden;
      engraving.classList.toggle('ts-pick',!editor.hidden);
      if(!editor.hidden){
        nearest(clock().pos);
        hint.textContent=t('Clique sur une note ou utilise les flèches. Modifications locales, exports inchangés.','Click a note or use arrows. Local edits only. Exports unchanged.');
      }
      update();
    };
    engraving.addEventListener('click',e=>{
      if(editor.hidden)return;
      const r=engraving.getBoundingClientRect(),time=hit(e.clientX-r.left,e.clientY-r.top);
      if(Number.isFinite(time))nearest(time);
    },{signal});
    prev.onclick=()=>move(choice-1);next.onclick=()=>move(choice+1);select.onchange=()=>move(Number(select.value));
    function mapAudio(){
      if(!rows.length)return;
      const audio=getAudio();
      if(audio===track)return;
      track=audio;mapped=[];
      const byPitch=new Map();
      for(const n of audio){
        if(!byPitch.has(n.midi))byPitch.set(n.midi,[]);
        byPitch.get(n.midi).push(n);
      }
      const used=new Set();
      for(const row of rows){
        const list=byPitch.get(row.midi)||[];
        let best,dist=.16;
        for(const n of list){
          if(n.time>row.time+.16)break;
          if(!used.has(n)&&Math.abs(n.time-row.time)<dist){best=n;dist=Math.abs(n.time-row.time)}
        }
        if(best)used.add(best);mapped.push(best);
      }
      syncAudio();
    }
    function syncAudio(){
      mapped.forEach((n,i)=>{if(n)n.midi=rows[i].midi+(changes[i]??rows[i].base)-rows[i].base});
    }
    function commit(value){
      if(!allowed||editor.hidden)return;
      pause();changes=value;syncAudio();
      try{localStorage.setItem(cacheKey,JSON.stringify(changes))}
      catch{hint.textContent=t('Enregistrement local indisponible','Local storage unavailable')}
      update();move(choice);redraw();
    }
    apply.onclick=()=>{
      if(!fret.value||!fret.checkValidity())return fret.reportValidity();
      const copy={...changes};
      if(+fret.value===rows[choice].base)delete copy[choice];else copy[choice]=+fret.value;
      history.push(changes);commit(copy);
      hint.textContent=mapped[choice]?t('Correction locale appliquée. Exports inchangés.','Local correction applied. Exports unchanged.'):t('Affichage corrigé. Note audio non identifiée.','Display updated. Audio note not matched.');
    };
    undo.onclick=()=>{if(history.length)commit(history.pop())};
    reset.onclick=()=>{history.push(changes);commit({})};

    function init(source,url){
      engraving.classList.remove('ts-pick');
      raw=source;rows=[];track=null;changes={};history=[];editor.hidden=views.hidden=edit.hidden=true;
      doc=new DOMParser().parseFromString(source,'application/xml');
      const bpm=Number(doc.querySelector('sound[tempo]')?.getAttribute('tempo')||doc.querySelector('per-minute')?.textContent);
      const beats=doc.querySelector('beats')?.textContent,unit=doc.querySelector('beat-type')?.textContent;
      const tuning=[...doc.querySelectorAll('staff-tuning')].slice(0,6).map(n=>n.querySelector('tuning-step')?.textContent+(Number(n.querySelector('tuning-alter')?.textContent)===1?'♯':Number(n.querySelector('tuning-alter')?.textContent)===-1?'♭':'')).join(' ');
      detail.textContent=[job.instrument==='piano'?'Piano':t('Guitare','Guitar'),tuning,job.capo?'Capo '+job.capo:'',beats&&unit?beats+'/'+unit:'',bpm?Math.round(bpm)+' BPM':''].filter(Boolean).join(' · ');
      if(job.instrument!=='guitare'||doc.querySelectorAll('part').length!==1||doc.querySelector('clef sign')?.textContent!=='TAB')return;
      views.hidden=false;
      if(!allowed){
        edit.hidden=!doc.querySelector('note technical fret');
        update();return;
      }
      let hash=0;for(let i=0;i<source.length;i++)hash=(Math.imul(hash,31)+source.charCodeAt(i))|0;
      cacheKey='ts:1:'+job.id+':'+url.split('download=').pop()+':'+hash;
      const timed=tabNotes(source,bpm||120,true);
      for(const n of timed){
        if(!n.element||!n.string||n.element.querySelector('tie,grace,notations tied[type="start"],notations tied[type="stop"]'))continue;
        const f=n.element.querySelector('technical fret');
        if(!f||!Number.isInteger(+f.textContent))continue;
        rows.push({...n,base:+f.textContent,measure:n.element.closest('measure').getAttribute('number')});
      }
      rows.sort((a,b)=>a.time-b.time);
      try{
        const saved=JSON.parse(localStorage.getItem(cacheKey)||'{}');
        rows.forEach((r,i)=>{if(Number.isInteger(saved[i])&&saved[i]>=0&&saved[i]<=24)changes[i]=saved[i]});
      }catch{}
      edit.hidden=!rows.length;update();mapAudio();
    }
    function transform(source,url){
      if(raw!==source)init(source,url);
      if(views.hidden)return source;
      if(!Object.keys(changes).length&&view==='tab')return source;
      if(!Object.keys(changes).length)return notation(doc,view);
      const copy=doc.cloneNode(true),list=copy.querySelectorAll('part > measure > note');
      for(const [id,f] of Object.entries(changes)){
        const row=rows[id],n=list[row.index],pitch=row.midi+f-row.base;
        const name=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][pitch%12];
        n.querySelector('technical fret').textContent=f;
        const p=n.querySelector('pitch');p.replaceChildren();
        el(p,'step','',name[0]);if(name.length===2)el(p,'alter','','1');
        el(p,'octave','',String(Math.floor(pitch/12)-1));n.querySelector('accidental')?.remove();
      }
      return notation(copy,view);
    }
    return {transform,mapAudio,recover(){
      if(views.hidden||view==='tab')return false;
      view='tab';update();return true;
    }};
  }
  window.TablurioStudio={attach};
})();
