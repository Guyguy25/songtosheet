(() => {
  'use strict';
  const scripts=new Map();
  const samples=new URL('sounds/',document.currentScript.src);
  const soundProfiles={
    guitare:{folder:'guitar-acoustic/',pitches:[40,43,46,49,52,55,58,61,64,67,70],label:'Guitare acoustique studio',volume:.52,release:.16,studio:true},
    piano:{folder:'piano-grand/',pitches:[21,24,30,36,42,48,54,60,66,72,78,84,90,96,102,108],label:'Son de piano à queue',volume:.27,release:.18}
  };
  const nylonProfile={folder:'guitar-nylon/',pitches:[40,45,50,55,59,64,69,74,79,83,88],label:'Guitare classique (nylon)',volume:.45,release:.14};
  const instrumentLabels={guitare:'Guitare',basse:'Basse',piano:'Piano',voix:'Voix'};
  const loadScript=(asset,version)=>{
    if(!scripts.has(asset))scripts.set(asset,new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=`/api/player-assets?asset=${asset}&v=${version}`;
      script.onload=resolve;
      script.onerror=()=>{scripts.delete(asset);script.remove();reject(new Error('Lecteur indisponible.'));};
      document.head.append(script);
    }));
    return scripts.get(asset);
  };
  const time=value=>`${Math.floor(value/60)}:${String(Math.floor(value%60)).padStart(2,'0')}`;
  const svg=(name,attributes)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
    return node;
  };
  async function read(url,signal,binary=false){
    const response=await fetch(url,{signal,credentials:'same-origin'});
    if(!response.ok)throw new Error('Export indisponible.');
    return binary?response.arrayBuffer():response.text();
  }

  function tabNotes(source,bpm){
    const document=new DOMParser().parseFromString(source,'application/xml');
    const pitchClass={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
    const result=[],ties=new Map();
    let divisions=1,measureStart=0,measureLength=240/bpm;
    for(const measure of document.querySelectorAll('part > measure')){
      let position=measureStart,onset=position;
      for(const item of measure.children){
        if(item.tagName==='attributes'){
          divisions=Number(item.querySelector('divisions')?.textContent)||divisions;
          const beats=Number(item.querySelector('time beats')?.textContent);
          const beatType=Number(item.querySelector('time beat-type')?.textContent);
          if(beats&&beatType)measureLength=beats*240/(beatType*bpm);
          continue;
        }
        const duration=Number(item.querySelector('duration')?.textContent)*60/(divisions*bpm);
        if(!duration)continue;
        if(item.tagName==='backup'){position-=duration;continue;}
        if(item.tagName!=='note'&&item.tagName!=='forward')continue;
        const chord=Boolean(item.querySelector('chord'));
        if(!chord)onset=position;
        const pitch=item.querySelector('pitch');
        if(pitch){
          const midi=(Number(pitch.querySelector('octave').textContent)+1)*12+
            pitchClass[pitch.querySelector('step').textContent]+Number(pitch.querySelector('alter')?.textContent||0);
          const string=Number(item.querySelector('technical string')?.textContent)||null;
          const key=`${midi}:${string??''}`;
          const previous=item.querySelector('tie[type="stop"]')&&ties.get(key);
          const note=previous||{time:onset,midi,duration,velocity:.7,string};
          if(previous)note.duration=onset+duration-note.time;
          else result.push(note);
          if(item.querySelector('tie[type="start"]'))ties.set(key,note);
          else ties.delete(key);
        }
        if(!chord)position+=duration;
      }
      measureStart=measure.getAttribute('implicit')==='yes'?position:measureStart+measureLength;
    }
    return result;
  }

  function guitarEntry(notes){
    const attacks=[];
    for(const note of [...notes].sort((a,b)=>a.time-b.time)){
      if(note.duration<.08||note.velocity<.2)continue;
      if(!attacks.length||note.time-attacks.at(-1)>.06)attacks.push(note.time);
      if(attacks.length===3)break;
    }
    return attacks[0]>=1&&attacks[2]-attacks[0]<=2?attacks[0]:0;
  }

  function addSoloSustain(notes,notation,bpm,end){
    const byPitch=new Map();
    for(const event of notation.sort((a,b)=>a.time-b.time)){
      if(!byPitch.has(event.midi))byPitch.set(event.midi,{events:[],next:0});
      byPitch.get(event.midi).events.push(event);
    }
    const strings=notes.map(note=>{
      const group=byPitch.get(note.midi);
      if(!group)return null;
      while(group.events[group.next]?.time<note.time-.055)group.next++;
      const event=group.events[group.next];
      if(!event||event.time>note.time+.055)return null;
      group.next++;
      return event.string;
    });
    const nextOnString=new Map();
    const sustain=Math.min(.6,45/bpm);
    let nextUnknown=end;
    for(let index=notes.length-1;index>=0;index--){
      const note=notes[index],string=strings[index];
      if(!string){nextUnknown=note.time;continue;}
      const stop=Math.min(note.time+sustain,nextOnString.get(string)??end,nextUnknown);
      note.ringDuration=Math.max(note.duration,stop-note.time);
      nextOnString.set(string,note.time);
    }
  }

  function guitarNotation(source){
    const xml=new DOMParser().parseFromString(source,'application/xml');
    for(const clef of xml.querySelectorAll('clef')){
      const sign=clef.querySelector('sign'),line=clef.querySelector('line');
      if(sign?.textContent!=='F'||!line)continue;
      sign.textContent='G';
      line.textContent='2';
      let octave=clef.querySelector('clef-octave-change');
      if(!octave){octave=xml.createElement('clef-octave-change');clef.append(octave);}
      octave.textContent='-1';
    }
    return new XMLSerializer().serializeToString(xml);
  }

  function mount(root,{scoreUrl,tabUrl,tabMidiUrl,midiUrl,instrument,guitarSound,sourceDuration,previewDuration,excerpt=false,preferTab=false,startAt=0,
                       findEntry=false,entryMidiUrl,soloSustain=false,accompaniment=false,comparison=false,onReady,onNotation,loadVocals,voiceControl=false,onPreviewEnd,onPreviewPause}){
    const controller=new AbortController();
    const {signal}=controller;
    const guitar=instrument==='guitare',piano=instrument==='piano';
    // The score is the only view: the piano roll is no longer offered.
    const showRoll=false;
    root.innerHTML=`
      <div class="sp-toolbar">
        ${showRoll?`<div class="sp-tabs" role="group" aria-label="Affichage">
          <button type="button" data-view="both" aria-pressed="true">Les deux</button>
          <button type="button" data-view="score" aria-pressed="false">Partition</button>
          <button type="button" data-view="roll" aria-pressed="false">Piano roll</button>
        </div>`:''}
        <div class="sp-zoom" role="group" aria-label="Zoom de la partition">
          <button type="button" data-zoom="-1" aria-label="Réduire la partition" title="Réduire la partition"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.3 15.3 20.5 20.5M7.8 10.5h5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
          <span>Zoom</span>
          <button type="button" data-zoom="1" aria-label="Agrandir la partition" title="Agrandir la partition"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.3 15.3 20.5 20.5M7.8 10.5h5.4M10.5 7.8v5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>
        <div class="sp-tools">
          <span class="sp-instrument" hidden></span>
          ${tabUrl?'<label class="sp-kind"><span class="sp-sr">Notation</span><select><option value="score">Partition</option><option value="tab">Tablature</option></select></label>':''}
          ${voiceControl&&loadVocals?`<div class="sp-voice" role="group" aria-label="Voix isolée">
            <button type="button" class="sp-voice-toggle" aria-pressed="true" title="Retirer la voix isolée pendant l’écoute">Voix</button>
            <input class="sp-voice-volume" type="range" min="0" max="100" step="1" value="65" aria-label="Volume de la voix · 65 %">
          </div>`:''}
          <label class="sp-meter" hidden><span class="sp-sr">Mesure de la notation</span><select title="Mesure de la notation (sans changer le son)"></select></label>
          <div class="sp-tempo" hidden>
            <span class="sp-tempo-label">Tempo écrit</span>
            <div class="notation-tempo" role="group" aria-label="Tempo écrit (sans modifier la vitesse de lecture)">
              <button type="button" data-tempo-scale="0.5" aria-pressed="false" aria-label="Demi-tempo" title="Demi-tempo · Modifie la notation, pas la vitesse de lecture">×0.5</button>
              <button type="button" data-tempo-scale="1" aria-pressed="true" aria-label="Tempo original" title="Tempo original">×1</button>
              <button type="button" data-tempo-scale="2" aria-pressed="false" aria-label="Double tempo" title="Double tempo · Modifie la notation, pas la vitesse de lecture">×2</button>
            </div>
          </div>
          <button type="button" class="sp-full" aria-label="Plein écran" title="Plein écran">⛶</button>
        </div>
      </div>
      <div class="sp-lock-strip" hidden>
        <span class="sp-lock-strip-icon" aria-hidden="true">🔒</span>
        <span class="sp-lock-strip-text"><strong></strong><span class="sp-lock-strip-progress" aria-hidden="true"><span></span></span></span>
      </div>
      <div class="sp-body">
        <div class="sp-sheet" tabindex="0" aria-label="Notation musicale"><p>Chargement de la partition…</p><div class="sp-engraving"></div>
          <div class="sp-continuation" hidden><div class="sp-continuation-notation" aria-hidden="true"></div><div class="sp-continuation-marks" aria-hidden="true"></div>
          <div class="sp-continuation-label"><span class="sp-lock-badge"><span aria-hidden="true">🔒</span> Suite masquée</span>
            <strong></strong><div class="sp-lock-progress" aria-hidden="true"><span></span></div><p></p>
            <a class="sp-lock-cta" href="/upgrade" data-unlock="partition" aria-haspopup="dialog">Débloquer la suite du morceau <span aria-hidden="true">↗</span></a>
            <small class="sp-continuation-later">Choisis d’abord ta version : tu pourras débloquer la suite juste après.</small></div></div>
        </div>
        ${showRoll?`<div class="sp-roll">
          <div class="sp-roll-heading"><span aria-hidden="true">●</span> Piano roll <small>Clique dans la grille pour te déplacer</small></div>
          <div class="sp-roll-scroll" tabindex="0" aria-label="Grille des notes"><p>Chargement des notes…</p></div>
        </div>`:''}
      </div>
      <div class="sp-dock">
      ${piano?`<div class="sp-keyboard" aria-hidden="true"></div>`:''}
      <div class="sp-controls">
        <button type="button" class="sp-restart" aria-label="Revenir au début" disabled>↶</button>
        <button type="button" class="sp-play" aria-label="Lire la transcription" disabled>▶</button>
        <span class="sp-time">0:00 / 0:00</span>
        <input class="sp-seek" type="range" min="0" max="1" step="0.01" value="0" aria-label="Position de lecture" disabled>
        <label class="sp-speed"><span class="sp-sr">Vitesse de lecture</span><select disabled>
          <option value="0.5">0,5×</option><option value="0.75">0,75×</option>
          <option value="1" selected>1×</option><option value="1.25">1,25×</option><option value="1.5">1,5×</option>
        </select></label>
        <span class="sp-audio-label">Transcription MIDI</span>
        <a class="sp-audio-credit" hidden target="_blank" rel="noopener" aria-label="Crédits audio">ⓘ</a>
      </div></div><p class="sp-source-duration" hidden></p>
      <p class="sp-source-duration sp-technique-key" hidden><strong>Lire la tablature</strong> · Cases alignées : ensemble · Cases décalées : une à une · Gratté : un coup sur plusieurs cordes · sl. : glissé · P : pull-off</p>
      <p class="sp-status" role="status" hidden></p>`;
    const get=selector=>root.querySelector(selector);
    const body=get('.sp-body'),pageScroll=root.closest('.app-scroll'),controls=get('.sp-dock');
    const sheet=get('.sp-sheet'),engraving=get('.sp-engraving'),sheetStatus=get('.sp-sheet p');
    const roll=get('.sp-roll'),scroll=get('.sp-roll-scroll'),play=get('.sp-play'),seek=get('.sp-seek');
    const keyboard=get('.sp-keyboard');
    const speed=get('.sp-speed select'),restart=get('.sp-restart'),kind=get('.sp-kind select');
    const zoomButtons=[...root.querySelectorAll('[data-zoom]')];
    const meterLabel=get('.sp-meter'),meterSelect=get('.sp-meter select'),tempoGroup=get('.sp-tempo');
    const tempoLabel=get('.sp-tempo-label'),tempoButtons=[...root.querySelectorAll('[data-tempo-scale]')];
    // Notation only (the sound and the cursor timing stay the same): meter and written note values.
    let notationMeter=null,notationScale=1,shownScale=1;
    const syncTempoButtons=()=>tempoButtons.forEach(button=>
      button.setAttribute('aria-pressed',String(Number(button.dataset.tempoScale)===notationScale)));
    const full=get('.sp-full');
    const instrumentBadge=get('.sp-instrument'),audioCredit=get('.sp-audio-credit');
    const profile=guitar&&guitarSound==='nylon'?nylonProfile:soundProfiles[instrument];
    const sampleFolder=profile?new URL(profile.folder,samples):null;
    instrumentBadge.textContent=guitar?(guitarSound==='nylon'?'Guitare classique':'Guitare acoustique'):instrumentLabels[instrument]||'';
    instrumentBadge.hidden=!instrumentBadge.textContent;
    if(profile){
      audioCredit.href=new URL('ATTRIBUTION.txt',sampleFolder);
      audioCredit.hidden=false;
    }
    full.hidden=!root.requestFullscreen;
    if(kind&&preferTab)kind.value='tab';

    let notes=[],duration=0,midi,position=startAt,rate=1,context,playing=false,starting=false,anchor=0,next=0,frame;
    let entry=0,playbackStart=0,initializedPosition=false;
    let score,scoreSystems=[],scoreLine,activeSystem,zoom=piano&&comparison ? .68 : 1,loadId=0,audioLoadId=0,resizeTimer;
    let playRequest=0;
    let chart,playhead,pixelsPerSecond=1;
    const keys=new Map(),rollInset=43;
    let activeKeys=new Set();
    const sounds=new Set();
    let sampleBuffers,noteBus;
    // Studio colour matches the local audition: a gentle shelf and a quiet room reflection.
    function noteOutput(){
      if(!profile?.studio)return context.destination;
      if(noteBus)return noteBus;
      noteBus=context.createBiquadFilter();noteBus.type='lowshelf';noteBus.frequency.value=220;noteBus.gain.value=1.5;
      const high=context.createBiquadFilter();high.type='highshelf';high.frequency.value=3400;high.gain.value=-2;
      const delay=context.createDelay(.2);delay.delayTime.value=.047;
      const mix=context.createGain();mix.gain.value=.09;
      const limiter=context.createDynamicsCompressor();limiter.threshold.value=-6;limiter.knee.value=6;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.15;
      noteBus.connect(high);high.connect(limiter);high.connect(delay).connect(mix).connect(limiter);limiter.connect(context.destination);
      return noteBus;
    }
    // With its own Voix control (whole songs), the voice plays along by default.
    let vocalsEnabled=Boolean(voiceControl&&loadVocals),vocalsBuffer,vocalsSource,vocalsDecode,vocalsGain,voiceVolume=.65;
    const now=()=>playing?Math.min(duration,Math.max(0,(context.currentTime-anchor)*rate)):position;
    const noteEnd=note=>note.time+(note.ringDuration??note.duration);

    function stopSounds(){
      for(const sound of sounds)sound.stop();
      sounds.clear();
      stopVocals();
    }
    function stopVocals(){
      if(vocalsSource){vocalsSource.stop();vocalsSource.disconnect();vocalsSource=null;}
      vocalsGain=null;
    }
    function scheduleVocals(from=now()){
      if(!vocalsEnabled||!vocalsBuffer||!playing)return;
      const when=Math.max(context.currentTime,anchor+from/rate);
      const offset=Math.max(0,(when-anchor)*rate);
      const length=Math.min(duration,vocalsBuffer.duration)-offset;
      if(length<=0)return;
      const source=context.createBufferSource();
      const gain=context.createGain();
      gain.gain.value=voiceVolume;
      source.buffer=vocalsBuffer;
      source.playbackRate.value=rate;
      source.connect(gain).connect(context.destination);
      source.onended=()=>{
        if(vocalsSource===source){vocalsSource=null;vocalsGain=null;}
        source.disconnect();gain.disconnect();
      };
      vocalsSource=source;
      vocalsGain=gain;
      source.start(when,offset,length);
    }
    function scheduleNote(note,offset){
      const attack=note.time+(note.strumDelay??0);
      const from=Math.max(context.currentTime,anchor+Math.max(offset,attack)/rate);
      const length=(noteEnd(note)-Math.max(offset,attack))/rate;
      if(length<=0)return;
      const gain=context.createGain();
      let sound,startAt=0;
      gain.gain.setValueAtTime(0,from);
      const release=profile?.release??.06;
      if(sampleBuffers){
        const pitch=profile.pitches.reduce((closest,key)=>Math.abs(key-note.midi)<Math.abs(closest-note.midi)?key:closest);
        const ratio=2**((note.midi-pitch)/12);
        const buffer=sampleBuffers.get(pitch);
        startAt=Math.max(0,offset-attack)*ratio/rate;
        if(startAt>=buffer.duration)return;
        sound=context.createBufferSource();
        sound.buffer=buffer;
        sound.playbackRate.value=ratio;
        const volume=profile.volume*note.velocity;
        gain.gain.linearRampToValueAtTime(volume,from+Math.min(.005,length/2));
        gain.gain.setValueAtTime(volume,from+length);
      }else{
        sound=context.createOscillator();
        sound.type='triangle';
        sound.frequency.value=440*2**((note.midi-69)/12);
        gain.gain.linearRampToValueAtTime(.055*note.velocity,from+Math.min(.018,length/2));
      }
      gain.gain.exponentialRampToValueAtTime(.0001,from+length+release-.005);
      sound.connect(gain).connect(noteOutput());
      sound.onended=()=>{sounds.delete(sound);sound.disconnect();gain.disconnect();};
      sounds.add(sound);
      if(sampleBuffers)sound.start(from,startAt);else sound.start(from);
      sound.stop(from+length+release);
    }

    function mapScore(display){
      const systems=new Map(), pages=new Map();
      const bounds=engraving.getBoundingClientRect();
      const scale=10*display.Zoom;
      const seconds=value=>{
        value/=shownScale;
        return midi?midi.header.ticksToSeconds(value*4*midi.header.ppq):value*2;
      };
      for(const row of display.GraphicSheet.MeasureList){
        const measure=row.find(item=>item?.ParentMusicSystem);
        if(!measure)continue;
        const system=measure.ParentMusicSystem;
        const page=system.Parent.PageNumber;
        if(!pages.has(page)){
          const element=engraving.querySelector('#osmdCanvasPage'+page);
          const rect=element?.getBoundingClientRect()??bounds;
          pages.set(page,{x:rect.left-bounds.left,y:rect.top-bounds.top});
        }
        const offset=pages.get(page);
        const source=measure.parentSourceMeasure;
        const start=seconds(source.AbsoluteTimestamp.RealValue);
        const end=seconds(source.AbsoluteTimestamp.RealValue+source.Duration.RealValue);
        const box=measure.PositionAndShape;
        const x=box.AbsolutePosition.x;
        if(!systems.has(system)){
          const staves=system.StaffLines;
          const top=staves[0].PositionAndShape.AbsolutePosition.y;
          const last=staves.at(-1);
          const bottom=last.PositionAndShape.AbsolutePosition.y+last.StaffHeight;
          systems.set(system,{start,top:offset.y+top*scale-4,height:(bottom-top)*scale+8,points:new Map()});
        }
        const line=systems.get(system);
        const addPoint=(time,unit)=>line.points.set(time,offset.x+unit*scale);
        addPoint(start,x);
        for(const staff of row){
          if(staff?.ParentMusicSystem!==system)continue;
          for(const entry of staff.staffEntries){
            const hasNote=entry.graphicalVoiceEntries.some(voice=>voice.notes.some(note=>!note.sourceNote.isRest()));
            if(!hasNote)continue;
            const time=seconds(entry.getAbsoluteTimestamp().RealValue);
            if(time>=start&&time<end)addPoint(time,entry.PositionAndShape.AbsolutePosition.x);
          }
        }
        addPoint(end,x+box.Size.width);
      }
      return [...systems.values()].map(line=>({...line,points:[...line.points].sort(([a],[b])=>a-b)}));
    }

    function findTimeIndex(items,value,timeOf){
      let low=0,high=items.length;
      while(low+1<high){
        const middle=Math.floor((low+high)/2);
        if(timeOf(items[middle])<=value)low=middle;else high=middle;
      }
      return low;
    }

    function syncScore(value,follow){
      if(!scoreLine||sheet.hidden||!scoreSystems.length)return;
      const line=scoreSystems[findTimeIndex(scoreSystems,value,item=>item.start)];
      const index=findTimeIndex(line.points,value,item=>item[0]);
      const [time,x]=line.points[index];
      const next=line.points[index+1];
      const fraction=next?Math.min(1,Math.max(0,(value-time)/(next[0]-time))):0;
      const left=next?x+(next[1]-x)*fraction:x;
      const changed=activeSystem!==line;
      activeSystem=line;
      scoreLine.style.transform=`translate(${left}px,${line.top}px)`;
      scoreLine.style.height=line.height+'px';
      if(follow&&(left>sheet.scrollLeft+sheet.clientWidth-20||left<sheet.scrollLeft)){
        sheet.scrollLeft=Math.max(0,left-55);
      }
      // Défilement anticipé : on garde visibles la ligne en cours ET la suivante.
      const ahead=scoreSystems[scoreSystems.indexOf(line)+1]?.height??0;
      if(follow&&changed&&comparison&&sheet.scrollHeight>sheet.clientHeight+1){
        if(line.top<sheet.scrollTop||line.top+line.height+ahead>sheet.scrollTop+sheet.clientHeight)
          sheet.scrollTo({top:Math.max(0,line.top-24),behavior:'smooth'});
      }else if(follow&&changed){
        const viewport=document.fullscreenElement===root?body:pageScroll;
        const bounds=viewport?.getBoundingClientRect();
        const header=viewport===pageScroll?pageScroll?.querySelector('.score-bar'):null;
        const top=(bounds?.top??0)+(header?.offsetHeight??0);
        let bottom=Math.min(bounds?.bottom??window.innerHeight,controls.offsetParent?controls.getBoundingClientRect().top:Infinity);
        // Barres fixées en bas de l'écran (lecteur mobile, clavier…) : la partition s'arrête au-dessus.
        if(viewport===pageScroll)for(const cover of document.querySelectorAll('[data-covers-bottom]')){
          const box=cover.getBoundingClientRect();
          if(box.height&&getComputedStyle(cover).position==='fixed'&&getComputedStyle(cover).visibility!=='hidden')bottom=Math.min(bottom,box.top);
        }
        const sheetBounds=sheet.getBoundingClientRect();
        if(sheetBounds.bottom<=top||sheetBounds.top>=bottom)return;
        const cursorBounds=scoreLine.getBoundingClientRect();
        const room=bottom-top-24;
        if(cursorBounds.top<top||cursorBounds.bottom+Math.min(ahead,Math.max(0,room-line.height))>bottom){
          (viewport||window).scrollBy({top:cursorBounds.top-top-24,behavior:'smooth'});
        }
      }
    }
    function update(value,follow=false){
      seek.value=value;
      get('.sp-time').textContent=`${time(value)} / ${time(duration)}`;
      if(playhead){
        const x=value*pixelsPerSecond+rollInset;
        playhead.setAttribute('x1',x);playhead.setAttribute('x2',x);
        if(follow&&(x>scroll.scrollLeft+scroll.clientWidth-40||x<scroll.scrollLeft)){
          scroll.scrollLeft=Math.max(0,x-80);
        }
      }
      if(keys.size)updateKeys(value,follow);
      syncScore(value,follow);
    }
    function pause(){
      playRequest++;
      position=now();playing=false;
      cancelAnimationFrame(frame);stopSounds();
      if(piano)updateKeys(position,false);
      play.textContent='▶';play.setAttribute('aria-label','Lire la transcription');
    }
    function tick(){
      if(!playing)return;
      const value=now();
      while(next<notes.length&&notes[next].time<=value+.16*rate)scheduleNote(notes[next++],value);
      update(value,true);
      if(value>=duration){
        pause();
        // A free preview played to its end: the host can offer the rest of the song right then.
        if(previewDuration&&!get('.sp-continuation').hidden)onPreviewEnd?.(get('.sp-lock-cta'));
        return;
      }
      frame=requestAnimationFrame(tick);
    }
    function schedule(){
      stopSounds();
      anchor=context.currentTime+.025-position/rate;
      scheduleVocals(position);
      next=notes.findIndex(note=>note.time>=position);
      if(next<0)next=notes.length;
      if(!playbackStart||position!==playbackStart){
        for(let i=0;i<next;i++)if(noteEnd(notes[i])>position)scheduleNote(notes[i],position);
      }
      cancelAnimationFrame(frame);tick();
    }
    function jump(value,follow=true){
      position=Math.max(0,Math.min(duration,value));
      if(playing)schedule();
      update(position,follow);
    }
    // Instrument samples (and the voice) are loaded in the background as soon as the player is
    // ready, so the first click on play starts at once instead of seeming to do nothing.
    let samplesReady=null;
    function ensureContext(){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!context&&Audio)context=new Audio();
      return context;
    }
    function loadSamples(){
      if(!profile||sampleBuffers)return Promise.resolve();
      samplesReady??=Promise.all(profile.pitches.map(async pitch=>{
        const data=await read(new URL(`${pitch}.mp3`,sampleFolder),signal,true);
        return [pitch,await context.decodeAudioData(data)];
      })).then(entries=>{sampleBuffers=new Map(entries);}).catch(error=>{samplesReady=null;throw error;});
      return samplesReady;
    }
    function prepareAudio(){
      if(signal.aborted||!ensureContext())return;
      loadSamples().catch(()=>{});
      if(vocalsEnabled&&!vocalsBuffer&&loadVocals){
        vocalsDecode??=loadVocals().then(bytes=>context.decodeAudioData(bytes.slice(0))).catch(error=>{vocalsDecode=null;throw error;});
        vocalsDecode.then(buffer=>{vocalsBuffer??=buffer;}).catch(()=>{});
      }
    }
    function busy(on){
      play.classList.toggle('is-loading',on);
      if(on){play.textContent='';play.setAttribute('aria-label','Chargement du son…');}
      else if(!playing){play.textContent='▶';play.setAttribute('aria-label','Lire la transcription');}
    }
    play.onclick=async()=>{
      if(playing){
        pause();
        // Pause volontaire sur un aperçu gratuit (après au moins 3 s d'écoute) : l'hôte peut proposer la suite.
        if(previewDuration&&!get('.sp-continuation').hidden&&position-playbackStart>=3)onPreviewPause?.(get('.sp-lock-cta'));
        return;
      }
      if(starting||play.disabled)return;
      const request=++playRequest;
      starting=true;
      try{
        if(!ensureContext())throw new Error('no audio');
        // Resumed inside the click itself: browsers only allow sound after a user gesture.
        const resumed=context.resume();
        if((profile&&!sampleBuffers)||(vocalsEnabled&&!vocalsBuffer))busy(true);
        await resumed;
        if(profile&&!sampleBuffers&&!signal.aborted)await loadSamples();
        if(signal.aborted||request!==playRequest)return;
        if(vocalsEnabled&&!vocalsBuffer){
          try{await setVocals(true);}catch{vocalsEnabled=false;}
        }
        if(signal.aborted||request!==playRequest)return;
        if(position>=duration)position=playbackStart;
        playing=true;
        play.textContent='❚❚';play.setAttribute('aria-label','Mettre en pause');
        schedule();
      }catch{
        if(!signal.aborted){
          const status=get('.sp-status');
          status.hidden=false;
          status.textContent=profile?'Le son de l’instrument n’a pas pu charger. Relance la lecture.':'La lecture audio est indisponible dans ce navigateur.';
        }
      }
      finally{starting=false;busy(false);}
    };
    seek.oninput=()=>jump(Number(seek.value));
    restart.onclick=()=>{sheet.scrollLeft=0;if(scroll)scroll.scrollLeft=0;jump(playbackStart);};
    speed.onchange=()=>{position=now();rate=Number(speed.value);if(playing)schedule();};

    function drawRoll(){
      const high=Math.min(127,notes.reduce((max,note)=>Math.max(max,note.midi),0)+2);
      const low=Math.max(0,Math.min(notes.reduce((min,note)=>Math.min(min,note.midi),127)-2,high-14));
      const rows=high-low+1;
      const row=Math.max(6,Math.min(13,Math.floor((Math.min(255,window.innerHeight*.25)-27)/rows)));
      const height=rows*row+26;
      pixelsPerSecond=Math.max(75,(scroll.clientWidth-rollInset)/duration);
      const rollWidth=Math.ceil(duration*pixelsPerSecond)+rollInset+1;
      chart=svg('svg',{width:rollWidth,height,role:'img','aria-label':'Hauteur et durée des notes MIDI'});
      for(let pitch=high;pitch>=low;pitch--){
        const y=26+(high-pitch)*row;
        const dark=[1,3,6,8,10].includes(pitch%12);
        chart.append(svg('rect',{x:0,y,width:rollWidth,height:row,class:dark?'sp-grid-dark':'sp-grid-light'}));
        if(pitch%12===0){
          const label=svg('text',{x:8,y:y+10,class:'sp-grid-label'});
          label.textContent=`Do${Math.floor(pitch/12)-1}`;chart.append(label);
        }
      }
      const unit=duration>90?4:duration>24?2:1;
      for(let second=0;second<duration;second+=unit){
        const x=rollInset+second*pixelsPerSecond,label=svg('text',{x:x+5,y:17,class:'sp-grid-label'});
        label.textContent=time(second);
        chart.append(svg('line',{x1:x,y1:0,x2:x,y2:height,class:'sp-grid-line'}),label);
      }
      for(const note of notes)chart.append(svg('rect',{
        x:rollInset+note.time*pixelsPerSecond,y:27+(high-note.midi)*row,
        width:Math.max(3,note.duration*pixelsPerSecond-1),height:row-2,rx:2,class:'sp-note'
      }));
      playhead=svg('line',{x1:rollInset,y1:25,x2:rollInset,y2:height,class:'sp-playhead'});
      chart.append(playhead);scroll.replaceChildren(chart);
      chart.addEventListener('click',event=>jump((event.clientX-chart.getBoundingClientRect().left-rollInset)/pixelsPerSecond));
      update(now());
    }

    function drawKeyboard(){
      const drawing=svg('svg',{viewBox:'0 0 728 86',width:728,height:86});
      const sharps=[],labels=[];
      let x=0;
      for(let pitch=21;pitch<=108;pitch++){
        const dark=[1,3,6,8,10].includes(pitch%12);
        const key=svg('rect',{x:dark?x-4.5:x,y:0,width:dark?9:14,height:dark?51:85,rx:2,
          class:dark?'sp-key-dark':'sp-key-light','data-midi':pitch});
        keys.set(pitch,key);
        if(dark)sharps.push(key);
        else{
          drawing.append(key);
          if(pitch%12===0){
            const label=svg('text',{x:x+7,y:76,'text-anchor':'middle',class:'sp-key-label'});
            label.textContent='Do'+(pitch/12-1);
            labels.push(label);
          }
          x+=14;
        }
      }
      drawing.append(...sharps,...labels);
      keyboard.append(drawing);
    }

    function updateKeys(value,follow){
      if(!keyboard?.clientWidth)return;
      const lit=new Set();
      if(playing){
        for(const note of notes){
          if(note.time>value)break;
          if(noteEnd(note)>value&&keys.has(note.midi))lit.add(note.midi);
        }
      }
      for(const pitch of activeKeys)if(!lit.has(pitch))keys.get(pitch).classList.remove('is-playing');
      for(const pitch of lit)if(!activeKeys.has(pitch))keys.get(pitch).classList.add('is-playing');
      activeKeys=lit;
      if(!follow||!lit.size||keyboard.scrollWidth<=keyboard.clientWidth)return;
      const left=Math.min(...[...lit].map(pitch=>Number(keys.get(pitch).getAttribute('x'))));
      const right=Math.max(...[...lit].map(pitch=>Number(keys.get(pitch).getAttribute('x'))))+14;
      if(left<keyboard.scrollLeft||right>keyboard.scrollLeft+keyboard.clientWidth)
        keyboard.scrollLeft=(left+right-keyboard.clientWidth)/2;
    }
    if(keyboard)drawKeyboard();

    const xml=new Map();
    let tabMidi;
    function writtenNotation(source){
      const tool=window.SongToSheetMeter,info=tool?.inspect(source);
      meterLabel.hidden=tempoGroup.hidden=!info;
      shownScale=1;
      if(!info)return source;
      const auto=info.meter.join('/');
      meterSelect.replaceChildren(...[['auto',`Mesure auto · ${auto}`],...tool.METERS.map(meter=>[meter.join('/'),meter.join('/')])]
        .map(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;return option;}));
      meterSelect.value=notationMeter?notationMeter.join('/'):'auto';
      tempoLabel.title=info.bpm?`Tempo écrit : ♩ = ${Math.round(info.bpm*notationScale)} BPM`:'Tempo de la notation, sans modifier la vitesse de lecture';
      syncTempoButtons();
      if(!notationMeter&&notationScale===1)return source;
      const meter=notationMeter||info.meter;
      const written=tool.transform(source,{meter,scale:notationScale});
      if(!written)return source;
      shownScale=notationScale;
      return written;
    }
    function loadXml(url){
      if(!xml.has(url))xml.set(url,read(url,signal).catch(error=>{xml.delete(url);throw error;}));
      return xml.get(url);
    }
    async function selectSound(){
      if(!midi||signal.aborted)return;
      const current=++audioLoadId,tab=kind?.value==='tab';
      if(playing)pause();
      for(const control of [play,seek,speed,restart])control.disabled=true;
      try{
        let track;
        if(tab&&tabMidiUrl){
          tabMidi??=read(tabMidiUrl,signal,true).then(buffer=>new window.Midi(buffer)).catch(error=>{tabMidi=undefined;throw error;});
          track=(await tabMidi).tracks.flatMap(part=>part.notes);
        }else if(tab){
          track=tabNotes(await loadXml(tabUrl),midi.header.tempos[0]?.bpm||120);
        }else{
          track=midi.tracks.flatMap(part=>part.notes);
        }
        const notation=soloSustain?await loadXml(scoreUrl).catch(()=>null):null;
        if(signal.aborted||current!==audioLoadId)return;
        if(!track.length)throw new Error('Aucune note à lire.');
        notes=track.filter(note=>!previewDuration||note.time<previewDuration).map(note=>({
          midi:note.midi,velocity:note.velocity,time:note.time,
          duration:previewDuration?Math.min(note.duration,previewDuration-note.time):note.duration
        })).sort((a,b)=>a.time-b.time);
        if(!notes.length)throw new Error('Aucune note dans cet aperçu.');
        if(accompaniment){
          let previous=-1,strings=0;
          notes.sort((a,b)=>a.time-b.time||a.midi-b.midi);
          for(const note of notes){
            strings=Math.abs(note.time-previous)<.005?strings+1:0;
            note.strumDelay=Math.min(strings,5)*.012;
            previous=note.time;
          }
        }
        const lastNote=notes.reduce((end,note)=>Math.max(end,note.time+note.duration),0);
        duration=accompaniment||comparison?Math.max(lastNote,previewDuration||sourceDuration||0):lastNote;
        if(notation){
          const bpm=midi.header.tempos[0]?.bpm||120;
          try{addSoloSustain(notes,tabNotes(notation,bpm),bpm,duration);}
          catch{/* A damaged tablature must not prevent MIDI playback. */}
        }
        playbackStart=entry?notes.find(note=>note.time>=entry-.035)?.time??0:0;
        if(!initializedPosition){
          position=startAt>playbackStart+.035?startAt:playbackStart;
          initializedPosition=true;
        }
        if(sourceDuration>0){
          const timing=get('.sp-source-duration');
          timing.textContent=`Audio importé : ${time(Math.round(sourceDuration))} · Dernière note du relevé : ${time(Math.round(lastNote))}`;
          timing.hidden=false;
        }
        position=Math.min(position,duration);
        seek.max=duration;
        get('.sp-audio-label').textContent=profile?.label??(tab?'Lecture de la tablature':'Transcription MIDI');
        for(const control of [play,seek,speed,restart])control.disabled=false;
        (window.requestIdleCallback||(fn=>setTimeout(fn,300)))(prepareAudio);
        if(scroll)drawRoll();
        else update(position);
        onReady?.(duration);
      }catch{
        if(!signal.aborted&&current===audioLoadId)showPlaybackError();
      }
    }
    function showPlaybackError(){
      if(scroll)scroll.textContent='Le piano roll est indisponible pour ce relevé.';
      else{
        const status=get('.sp-status');
        status.textContent='La lecture est indisponible pour cette tablature.';
        status.hidden=false;
      }
      onReady?.(0);
    }
    // La suite floutée a la longueur du reste du morceau : 30 s sur 2 min → les 3/4 de la page sont flous.
    // Le décor reprend l'aperçu lui-même, flouté dans l'image : la suite n'est jamais envoyée au navigateur.
    function sizeContinuation(){
      const continuation=get('.sp-continuation');
      if(!continuation||continuation.hidden)return;
      const base=engraving.offsetHeight;
      if(!base)return;
      const longer=sourceDuration>previewDuration+.05;
      const rest=longer?(sourceDuration-previewDuration)/previewDuration:1;
      const height=Math.round(Math.min(base*rest,base*12,26000));
      continuation.style.setProperty('--sp-cont-h',Math.max(430,height)+'px');
      const art=engraving.querySelector('svg');
      const notation=get('.sp-continuation-notation');
      if(art){
        let markup=new XMLSerializer().serializeToString(art);
        const open=markup.indexOf('>')+1;
        markup=markup.slice(0,open)+'<defs><filter id="sp-blur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="5"/></filter></defs><g filter="url(#sp-blur)">'+
          markup.slice(open,markup.lastIndexOf('</svg>'))+'</g></svg>';
        notation.replaceChildren();
        notation.classList.add('is-score');
        notation.style.backgroundImage=`url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}")`;
        notation.style.backgroundSize=`${art.getBoundingClientRect().width||engraving.clientWidth}px auto`;
      }
      const marks=get('.sp-continuation-marks');
      marks.replaceChildren();
      if(!longer)return;
      const total=Math.max(430,height),span=sourceDuration-previewDuration;
      const step=span>240?60:30;
      const add=(at,text,end)=>{
        const mark=document.createElement('span');
        mark.className='sp-continuation-mark'+(end?' is-end':'');
        mark.style.top=Math.round(at)+'px';
        mark.textContent=text;
        marks.append(mark);
      };
      for(let t=Math.ceil((previewDuration+1)/step)*step;t<sourceDuration-step/2;t+=step)
        if((t-previewDuration)/span*total>360)add((t-previewDuration)/span*total,time(t));
      add(total-34,`🔒 Fin du morceau · ${time(Math.round(sourceDuration))}`,true);
    }
    async function drawSheet(){
      get('.sp-technique-key').hidden=!guitar||kind?.value!=='tab';
      const continuation=get('.sp-continuation');
      // Un extrait choisi dans un lien ne donne pas la durée totale du morceau : la suite existe quand même.
      const longer=sourceDuration>previewDuration+.05;
      continuation.hidden=!(previewDuration&&(longer||excerpt));
      if(!continuation.hidden){
        // Décor flouté uniquement : la suite du relevé n'est jamais envoyée au navigateur.
        get('.sp-continuation-notation').innerHTML=(window.SongToSheetFlow?.placeholderNotation(
          instrument,kind?kind.value==='tab':preferTab)||'').repeat(3);
        get('.sp-lock-cta').dataset.unlock=(kind?kind.value==='tab':preferTab)?'tablature':'partition';
        const seconds=Math.round(previewDuration);
        const share=Math.max(1,Math.min(99,Math.round(previewDuration/sourceDuration*100)));
        get('.sp-continuation-label strong').textContent=longer
          ?`Tu n’as accès qu’à ${share} % du morceau`:`Tu n’as accès qu’à un extrait de ${seconds} secondes`;
        get('.sp-lock-progress').hidden=!longer;
        if(longer)get('.sp-lock-progress span').style.width=Math.max(4,Math.min(100,previewDuration/sourceDuration*100))+'%';
        get('.sp-continuation-label p').textContent=(longer
          ?`Ton aperçu couvre ${time(seconds)} sur ${time(Math.round(sourceDuration))}. Tout ce qui est flouté en dessous, c’est la suite de ta partition.`
          :'La suite du morceau est masquée, juste en dessous.')+' Débloque-la pour jouer le morceau jusqu’au bout.';
        // A paying account is not locked out: the whole song is one click away, launched by them.
        const user=window.SongToSheetCurrentUser;
        // A song bought once for this preview (4,99 €) counts as paid for it.
        const bought=window.SongToSheetSongBought===true&&(user?.plan||'free')==='free';
        const paid=(user?.plan||'free')!=='free'||bought;
        // Starter whose whole song of the 24 h is used: say when the next one comes, not "Générer la suite".
        const waitMs=user?.plan==='starter'&&user.starter_until?new Date(user.starter_until).getTime()-Date.now():0;
        const waiting=paid&&!bought&&waitMs>0;
        continuation.classList.toggle('is-included',paid&&!waiting);
        continuation.classList.toggle('is-waiting',waiting);
        const badge=get('.sp-lock-badge');
        badge.replaceChildren();
        const icon=document.createElement('span');
        icon.setAttribute('aria-hidden','true');
        icon.textContent=paid?'✦':'🔒';
        if(waiting)icon.textContent='⏳';
        badge.append(icon,waiting?' Morceau du jour utilisé':bought?' Morceau débloqué':paid?' Inclus dans ton abonnement':' Suite masquée');
        if(waiting){
          const minutes=Math.ceil(waitMs/60000),hours=Math.floor(minutes/60);
          get('.sp-continuation-label strong').textContent=`Prochain morceau complet dans ${hours?hours+' h '+String(minutes%60).padStart(2,'0'):minutes+' min'}`;
          get('.sp-continuation-label p').textContent='Starter inclut 1 morceau entier toutes les 24 h. Passe au Pro pour ne pas attendre.';
        }else if(bought){
          get('.sp-continuation-label strong').textContent='Tu as débloqué ce morceau';
          get('.sp-continuation-label p').textContent='Génère la suite quand tu veux : elle est prête en général en moins d’une minute.';
        }else if(paid){
          get('.sp-continuation-label strong').textContent='Le morceau entier est inclus dans ton abonnement';
          get('.sp-continuation-label p').textContent='Génère la suite quand tu veux : elle est prête en général en moins d’une minute.';
        }
        const cta=get('.sp-lock-cta');
        cta.textContent=(waiting?'Voir mes options':paid?cta.dataset.paidLabel||'Générer la suite':cta.dataset.freeLabel||'Débloquer la suite du morceau')+' ';
        const arrow=document.createElement('span');
        arrow.setAttribute('aria-hidden','true');
        arrow.textContent='↗';
        cta.append(arrow);
      }
      // Discreet line from the opening: how much of the song this preview covers. No button here:
      // the offer comes after the value, under the blurred rest and when the preview ends.
      const strip=get('.sp-lock-strip');
      if(strip){
        strip.hidden=continuation.hidden;
        if(!continuation.hidden){
          const paidAccess=continuation.classList.contains('is-included'),waitingAccess=continuation.classList.contains('is-waiting');
          strip.classList.toggle('is-included',paidAccess);strip.classList.toggle('is-waiting',waitingAccess);
          get('.sp-lock-strip-icon').textContent=waitingAccess?'⏳':paidAccess?'✦':'🔒';
          const longer=sourceDuration>previewDuration+.05,seconds=Math.round(previewDuration);
          get('.sp-lock-strip-text strong').textContent=waitingAccess||paidAccess?get('.sp-continuation-label strong').textContent
            :longer?`Aperçu gratuit : ${time(seconds)} sur ${time(Math.round(sourceDuration))}`:`Aperçu gratuit de ${seconds} s`;
          get('.sp-lock-strip-progress').hidden=!longer;
          if(longer)get('.sp-lock-strip-progress span').style.width=Math.max(4,Math.min(100,previewDuration/sourceDuration*100))+'%';
        }
      }
      if(sheet.hidden||signal.aborted)return;
      const current=++loadId,url=kind?.value==='tab'?tabUrl:scoreUrl;
      try{
        const [,source]=await Promise.all([loadScript('score','2.3.0'),loadXml(url)]);
        if(current!==loadId||signal.aborted||sheet.hidden)return;
        onNotation?.(source);
        scoreLine=null;
        engraving.replaceChildren();
        const shown=writtenNotation(source);
        const display=new window.opensheetmusicdisplay.OpenSheetMusicDisplay(engraving,{
          backend:'svg',autoResize:false,drawTitle:false,drawSubtitle:false,drawComposer:false,drawCredits:false,
          // A re-barred notation has lost its beams: let the engraver group the notes by beat.
          autoBeam:shown!==source,
          cursorsOptions:[{type:0,color:'#7549eb',alpha:.48,follow:false}]
        });
        await display.load(guitar&&url===scoreUrl?guitarNotation(shown):shown);
        if(current!==loadId||signal.aborted||sheet.hidden)return;
        score=display;score.Zoom=zoom;score.render();
        scoreSystems=mapScore(display);activeSystem=null;
        scoreLine=document.createElement('div');
        scoreLine.className='sp-score-playhead';
        scoreLine.setAttribute('aria-hidden','true');
        engraving.append(scoreLine);
        sheetStatus.hidden=true;syncScore(now(),playing);
        sizeContinuation();
      }catch{
        if(current!==loadId||signal.aborted)return;
        sheetStatus.hidden=false;sheetStatus.textContent='La notation ne s’affiche pas. Tu peux utiliser le PDF ou le MusicXML.';
      }
    }
    const buttons=[...root.querySelectorAll('[data-view]')];
    for(const button of buttons)button.onclick=()=>{
      const view=button.dataset.view;
      sheet.hidden=view==='roll';roll.hidden=view==='score';
      if(keyboard)keyboard.hidden=view==='roll';
      for(const item of buttons)item.setAttribute('aria-pressed',String(item===button));
      if(!sheet.hidden){if(score)syncScore(now(),false);else drawSheet();}
    };
    for(const button of zoomButtons)button.onclick=()=>{
      zoom=Math.min(1.7,Math.max(.65,zoom+Number(button.dataset.zoom)*.15));
      drawSheet();
    };
    if(kind)kind.onchange=()=>{drawSheet();selectSound();};
    meterSelect.onchange=()=>{
      notationMeter=meterSelect.value==='auto'?null:meterSelect.value.split('/').map(Number);
      drawSheet();
    };
    for(const button of tempoButtons)button.onclick=()=>{
      const next=Number(button.dataset.tempoScale);
      if(![.5,1,2].includes(next)||next===notationScale)return;
      notationScale=next;
      syncTempoButtons();
      drawSheet();
    };
    full.onclick=()=>{const action=document.fullscreenElement===root?document.exitFullscreen():root.requestFullscreen();action.catch(()=>{});};
    let width=0,rollWidth=0;
    const observer=new ResizeObserver(()=>{
      if(scroll?.clientWidth&&scroll.clientWidth!==rollWidth){
        rollWidth=scroll.clientWidth;
        if(notes.length)drawRoll();
      }
      const available=sheet.clientWidth;
      if(!available||Math.abs(available-width)<2)return;
      width=available;
      clearTimeout(resizeTimer);resizeTimer=setTimeout(drawSheet,140);
    });
    observer.observe(sheet);
    if(scroll)observer.observe(scroll);
    const entryMidi=entryMidiUrl?read(entryMidiUrl,signal,true).catch(()=>null):null;
    Promise.all([loadScript('midi','2.0.28'),read(midiUrl,signal,true),entryMidi]).then(([,buffer,entryBuffer])=>{
      if(signal.aborted)return;
      midi=new window.Midi(buffer);
      if(findEntry){
        try{
          const original=entryMidiUrl?(entryBuffer&&new window.Midi(entryBuffer)):midi;
          if(original)entry=guitarEntry(original.tracks.flatMap(track=>track.notes));
        }catch{/* Playback can start at zero when the original MIDI is unavailable. */}
      }
      selectSound();
      if(score)drawSheet();
    }).catch(()=>{if(!signal.aborted)showPlaybackError();});
    const dispose=()=>{
      controller.abort();pause();observer.disconnect();clearTimeout(resizeTimer);
      if(context&&context.state!=='closed')context.close().catch(()=>{});
    };
    async function setVocals(enabled){
      vocalsEnabled=enabled&&Boolean(loadVocals);
      if(!vocalsEnabled){
        stopVocals();
        return;
      }
      if(!context)return;
      try{
        if(!vocalsBuffer){
          vocalsDecode??=loadVocals().then(bytes=>context.decodeAudioData(bytes.slice(0)))
            .catch(error=>{vocalsDecode=null;throw error;});
          vocalsBuffer=await vocalsDecode;
        }
        if(!signal.aborted&&!vocalsSource)scheduleVocals();
      }catch(error){if(!signal.aborted)vocalsEnabled=false;throw error;}
    }
    dispose.position=now;
    dispose.seek=jump;
    dispose.play=()=>play.onclick();
    dispose.pause=pause;
    dispose.playing=()=>playing;
    dispose.setVocals=setVocals;
    dispose.setNotation=({meter,scale}={})=>{
      if(meter!==undefined)notationMeter=meter;
      if([.5,1,2].includes(scale))notationScale=scale;
      syncTempoButtons();
      drawSheet();
    };
    dispose.notation=()=>({meter:notationMeter,scale:notationScale});
    dispose.setZoom=value=>{
      const next=Math.min(1.7,Math.max(.65,value));
      if(next===zoom)return;
      zoom=next;drawSheet();
    };
    const voiceToggle=get('.sp-voice-toggle'),voiceSlider=get('.sp-voice-volume');
    if(voiceToggle){
      const showVoice=()=>{
        voiceToggle.setAttribute('aria-pressed',String(vocalsEnabled));
        voiceToggle.title=(vocalsEnabled?'Retirer':'Ajouter')+' la voix isolée pendant l’écoute';
        voiceSlider.hidden=!vocalsEnabled;
      };
      voiceToggle.addEventListener('click',async()=>{
        const enabled=!vocalsEnabled;
        vocalsEnabled=enabled;showVoice();
        try{await setVocals(enabled);}catch{vocalsEnabled=false;}
        showVoice();
      });
      voiceSlider.addEventListener('input',()=>{
        dispose.setVocalVolume(Number(voiceSlider.value)/100);
        voiceSlider.setAttribute('aria-label',`Volume de la voix · ${voiceSlider.value} %`);
      });
      showVoice();
    }
    dispose.setVocalVolume=value=>{
      voiceVolume=Math.min(1,Math.max(0,value));
      if(vocalsGain)vocalsGain.gain.setTargetAtTime(voiceVolume,context.currentTime,.025);
    };
    return dispose;
  }
  window.SongToSheetPlayer={mount,tabNotes};
})();
