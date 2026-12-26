(() => {
  'use strict';

  const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const add = (parent, tag, className, label) => {
    const node = document.createElement(tag);
    node.className = className;
    if (label) node.textContent = label;
    parent.append(node);
    return node;
  };

  // Mobile : chaque version tient en un onglet court, avec deux jauges lisibles au lieu des pourcentages.
  const TAB_HINTS = {solo:'Note à note', arrangement:'Deux mains', playable:'Débutant', yourmt3:'Toutes les notes',
    basic:'Relevé brut', reduction:'Mélodie et accords'};
  const tabHint = key => TAB_HINTS[key] || (key.startsWith('solo-') ? 'Mélodie' : key.startsWith('held-') ? 'Accords tenus' :
    key.startsWith('rhythm-') ? 'Rythmique' : '');
  const LEVELS = ['Faible', 'Moyenne', 'Bonne', 'Très bonne', 'Excellente'];
  function meter(parent, label, value) {
    const level = [40, 60, 75, 90].filter(threshold => value >= threshold).length;
    const item = add(parent, 'div', '');
    add(item, 'dt', '', label);
    const bar = add(item, 'dd', '');
    bar.title = `${value} %`;
    for (let i = 0; i < 5; i++) add(bar, 'i', i <= level ? 'on' : '');
    add(bar, 'b', '', LEVELS[level]);
  }

  const pitchClasses = {C:0, D:2, E:4, F:5, G:7, A:9, B:11};
  const pitchNames = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const chordKinds = {
    major: ['', [0,4,7]], minor: ['m', [0,3,7]], 'major-seventh': ['maj7', [0,4,7,11]],
    dominant: ['7', [0,4,7,10]], 'minor-seventh': ['m7', [0,3,7,10]],
    'suspended-second': ['sus2', [0,2,7]], 'suspended-fourth': ['sus4', [0,5,7]],
    diminished: ['dim', [0,3,6]], augmented: ['aug', [0,4,8]], power: ['5', [0,7]]
  };

  function readChords(source) {
    const part = new DOMParser().parseFromString(source, 'application/xml').querySelector('score-partwise > part');
    if (!part) return [];
    const labeled = Boolean(part.querySelector('harmony'));
    const capo = Number(part.querySelector('staff-details capo')?.textContent || 0);
    const shapes = new Map();
    const pitchClass = (step, alter) => (pitchClasses[step] + Number(alter || 0) + 12) % 12;
    const text = (node, selector) => node.querySelector(selector)?.textContent;
    let harmony, notes = [];

    function save(name, tones) {
      if (shapes.has(name)) return;
      const frets = Array(6).fill(null);
      for (const {string, fret} of tones) frets[6-string] = fret;
      shapes.set(name, {name, frets});
    }

    function finishAttack() {
      if (!labeled) {
        const pcs = new Set(notes.map(note => note.pc));
        if (pcs.size >= 3) {
          const matches = [...pcs].flatMap(root => Object.values(chordKinds)
            .filter(([, intervals]) => intervals.length === pcs.size &&
              intervals.every(interval => pcs.has((root + interval) % 12)))
            .map(([suffix]) => pitchNames[root] + suffix));
          if (matches.length === 1) save(matches[0], notes);
        }
      } else if (harmony && !shapes.has(harmony.name)) {
        for (const note of notes) {
          if (harmony.pcs.includes(note.pc)) harmony.tones.set(note.string, note);
        }
        const tones = [...harmony.tones.values()];
        const frets = tones.map(note => note.fret).filter(Boolean);
        if (harmony.pcs.every(pc => tones.some(note => note.pc === pc)) &&
            Math.max(...frets) - Math.min(...frets) <= 4) save(harmony.name, tones);
      }
      notes = [];
    }

    for (const measure of part.querySelectorAll('measure')) {
      for (const node of measure.children) {
        if (node.localName === 'harmony') {
          finishAttack();
          const step = text(node, 'root-step');
          const alter = Number(text(node, 'root-alter') || 0);
          const kind = chordKinds[text(node, 'kind')];
          const root = pitchClass(step, alter);
          harmony = kind && Number.isFinite(root) ? {
            name: step + (alter === 1 ? '#' : alter === -1 ? '♭' : '') + kind[0],
            pcs: kind[1].map(interval => (root + interval) % 12),
            tones: new Map()
          } : null;
        } else if (node.localName === 'note') {
          if (!node.querySelector('chord')) finishAttack();
          const string = Number(text(node, 'technical string'));
          const fret = Number(text(node, 'technical fret') ?? -1);
          const pc = (pitchClass(text(node, 'pitch step'), text(node, 'pitch alter')) - capo + 12) % 12;
          if (Number.isInteger(string) && string >= 1 && string <= 6 &&
              Number.isInteger(fret) && fret >= 0 && fret <= 36 && Number.isFinite(pc)) {
            notes.push({string, fret, pc});
          }
        }
      }
      finishAttack();
    }
    return [...shapes.values()];
  }

  function chordDiagram({name, frets}) {
    const item = document.createElement('li');
    item.className = 'guitar-chord';
    add(item, 'strong', '', name);
    const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chart.setAttribute('viewBox', '0 0 106 106');
    chart.setAttribute('role', 'img');
    const en = window.TablurioI18n?.lang === 'en';
    const strings = en ? ['Low E','A','D','G','B','High E'] : ['Mi grave','La','Ré','Sol','Si','Mi aigu'];
    chart.setAttribute('aria-label', name + ' · ' + frets.map((fret, i) =>
      strings[i] + ' ' + (fret === null ? (en ? 'muted' : 'muette') : fret === 0 ? (en ? 'open' : 'à vide') : (en ? 'fret ' : 'case ') + fret)).join(', '));
    item.append(chart);
    const mark = (tag, attributes, label) => {
      const node = document.createElementNS(chart.namespaceURI, tag);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      if (label) node.textContent = label;
      chart.append(node);
    };
    const pressed = frets.filter(fret => fret > 0);
    const lowest = Math.min(...pressed);
    const first = lowest >= 5 && pressed.length ? lowest : 1;
    const rows = Math.max(4, ...pressed.map(fret => fret-first+1));
    const rowHeight = 75 / rows;
    for (let row=0; row<=rows; row++) {
      const y = 22 + row*rowHeight;
      mark('line', {x1:23, x2:93, y1:y, y2:y, 'stroke-width':row === 0 && first === 1 ? 3 : 1});
    }
    if (first > 1 && pressed.length) mark('text', {x:10, y:22+rowHeight/2}, String(first));
    frets.forEach((fret, i) => {
      const x = 23 + 14*i;
      mark('line', {x1:x, x2:x, y1:22, y2:97});
      if (fret === null) mark('text', {x, y:12}, '×');
      else if (fret === 0) mark('circle', {cx:x, cy:12, r:3.2, class:'open-string'});
      else mark('circle', {cx:x, cy:22+(fret-first+.5)*rowHeight, r:5, class:'fretted-string'});
    });
    return item;
  }

  // La version ouverte d'office : celle que la personne a déjà choisie, sinon celle de l'IA,
  // sinon la mieux notée par la communauté, sinon le relevé d'origine.
  function defaultVersion({versions = [], selected = null}) {
    return (versions.find(version => version.key === selected) ||
      versions.find(version => version.recommended && version.recommendation_source === 'ai') ||
      versions.find(version => version.recommended) ||
      versions.find(version => version.key === 'original-v1') || versions[0])?.key ?? null;
  }

  // One shared recording for all versions. The existing score player owns the clock.
  function audition(root, job, signal, piano, speed, seek, cards, current, voiceRow) {
    if (!job.preview_limit || !job.reference_available) return null;
    const en = document.documentElement.lang.startsWith('en');
    const t = (fr, eng) => en ? eng : fr;
    const modes=add(root,'div','tb-sources');
    modes.setAttribute('role','group');
    modes.setAttribute('aria-label',t('Source audio','Audio source'));
    const notice=add(modes,'span','sp-sr');
    notice.setAttribute('role','status');
    const graph=add(root,'div','tb-ref-graph');
    const canvas = add(graph,'canvas','');
    canvas.width=1200;canvas.height=90;
    const scrub = add(graph,'input','');
    scrub.type='range';scrub.min=0;scrub.step=.01;scrub.max=seek.max;scrub.value=0;
    scrub.setAttribute('aria-label',t('Position dans l’extrait','Preview position'));
    const clip = new Audio();
    clip.preservesPitch=true;
    let url,mode=1,available=false,lastX=-1,peaks=[],pending=false,disposed=false;
    const labels=[t('Audio original','Original audio'),t('Transcription','Transcription'),t('Les deux','Both')];
    const hint=[t('Enregistrement original · Suis les notes en temps réel.','Original recording · Follow the notes in real time.'),
      t('Écoute les notes générées ou compare-les avec l’original.','Listen to your notes or compare them with the original.'),
      t('Lecture synchronisée · Original et transcription ensemble.','Synced playback · Original and transcription together.')];
    const buttons=labels.map((label,i)=>{
      const b=add(modes,'button','',label);
      b.type='button';
      b.title=hint[i];
      b.onclick=()=>select(i);
      return b;
    });
    function select(i){
      mode=available?i:1;
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===mode)));
      notice.textContent=hint[mode];
      if(voiceRow)voiceRow.hidden=mode!==1;
      for(const card of cards){
        card.player?.setTranscriptionLevel?.([0,1,.75][mode]);
        card.player?.setVocalVolume(mode===1?current().voiceVolume:0);
      }
      clip.volume=mode===2 ? .55 : 1;
      follow(true);
    }
    function fallback(){
      if(disposed)return;
      available=false;
      select(1);
      modes.hidden=graph.hidden=true;
      notice.textContent=t('Original indisponible. La transcription reste accessible.','Original unavailable. You can still play your score.');
    }
    function follow(force=false){
      const {active}=current();
      if(mode===1||!active?.player.playing()){
        if(!clip.paused)clip.pause();
        return;
      }
      const pos=active.player.position();
      if(pos>=clip.duration)return;
      const rate=Number(speed.value);
      if(clip.playbackRate!==rate)clip.playbackRate=rate;
      if(force||(!clip.seeking&&Math.abs(clip.currentTime-pos)>.085))clip.currentTime=pos;
      if(clip.paused&&!pending){
        pending=true;
        clip.play().catch(err=>{if(err.name!=='AbortError')fallback();}).finally(()=>{pending=false;});
      }
    }
    speed.addEventListener('change',()=>follow(true),{signal});
    scrub.oninput=()=>{seek.value=scrub.value;seek.oninput();follow(true);};
    function paint(pos){
      scrub.value=pos;
      const x=Math.round(1200*pos/Number(scrub.max));
      if(x===lastX||!peaks.length)return;
      lastX=x;
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,1200,90);
      peaks.forEach((h,i)=>{
        ctx.fillStyle=i*8<x?'#7549eb':'#d7cdef';
        ctx.fillRect(i*8,45-h,5,h*2);
      });
      ctx.fillStyle='#7549eb';ctx.fillRect(x,0,4,90);
    }
    modes.hidden=graph.hidden=true;
    async function prepare(){
      const response=await fetch('/api/track?reference=1&id='+encodeURIComponent(job.id),{signal,cache:'no-store'});
      if(!response.ok||disposed)return;
      const blob=await response.blob();
      if(disposed)return;
      url=URL.createObjectURL(blob);
      clip.onerror=fallback;
      clip.oncanplay=()=>{
        if(available||disposed)return;
        available=true;
        modes.hidden=graph.hidden=false;
        select(1);refresh();
      };
      clip.src=url;clip.preload='auto';clip.load();
      try{
        const decoder=new OfflineAudioContext(1,1,44100);
        const samples=(await decoder.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
        const step=Math.floor(samples.length/150);
        peaks=Array.from({length:150},(_,i)=>{
          let peak=0;
          for(let j=i*step;j<(i+1)*step;j+=5)peak=Math.max(peak,Math.abs(samples[j]));
          return 3+41*Math.sqrt(peak);
        });
        if(!disposed)refresh();
      }catch{graph.classList.add('tb-simple');}
    }
    function refresh(){
      const {position}=current();
      scrub.disabled=seek.disabled;
      if(available)paint(position);
      follow();
    }
    signal.addEventListener('abort',()=>{
      disposed=true;clip.oncanplay=clip.onerror=null;clip.pause();clip.removeAttribute('src');clip.load();
      if(url)URL.revokeObjectURL(url);
    },{once:true});
    if(job.reference_available)prepare().catch(()=>{});
    return {modes,graph,refresh,update(pos){if(available){paint(pos);follow();}},volume(v){return mode===1?v:0;}};
  }

  function mount(root, job, {api, post, fullStatus = () => 'completed'}) {
    // Versions whose whole song was generated (failed ones can be generated again).
    const owned = Object.fromEntries(Object.entries(job.full_jobs || {})
      .filter(([, id]) => fullStatus(id) !== 'failed'));
    const piano = job.instrument === 'piano';
    const question = piano ? 'Quelle partition piano préfères-tu ?' : 'Quelle tablature préfères-tu ?';
    const chosenTitle = piano ? 'Ta partition piano' : 'Ta tablature';
    const controller = new AbortController();
    const {signal} = controller;
    const exportUrl = name => `/api/track?id=${encodeURIComponent(job.id)}&download=${encodeURIComponent(name)}`;
    const heading = add(root, 'h2', '', question);
    const status = add(root, 'p', 'guitar-comparison-status', piano ? 'Chargement des partitions…' : 'Chargement des tablatures…');
    status.setAttribute('role', 'status');
    const cards = [];
    // The page header offers a slot for the playback controls; fall back to the comparison itself.
    const bar = document.getElementById('score-bar-controls');
    const versionLinks = document.getElementById('score-download-version');
    let active, focused, frame, position = 0, token, saving = false;
    let showPlay = () => {}, showVoice = () => {}, syncPicker = () => {}, justVoted = false;
    let voiceEnabled = false, voiceRequest, voiceVolume = .4;
    const loadVocals = job.downloads?.includes('vocals') ? () => {
      voiceRequest ??= fetch(exportUrl('vocals'), {signal}).then(response => {
        if (!response.ok) throw new Error('La piste voix est indisponible.');
        return response.arrayBuffer();
      }).catch(error => {voiceRequest = null; throw error;});
      return voiceRequest;
    } : null;
    // La voix accompagne l'écoute par défaut ; c'est à l'utilisateur de la retirer.
    voiceEnabled = Boolean(loadVocals);
    loadVocals?.().catch(() => {});

    function decorate(data) {
      token = data.token;
      for (const card of cards) {
        const current = data.versions.find(version => version.key === card.key);
        card.available = Boolean(current);
        card.badge.hidden = !current?.recommended;
        card.badge.textContent = current?.recommendation_source === 'ai' ? 'Recommandé par l’IA' : 'Recommandé';
        if (card.summary) {
          card.summary.textContent = current?.recommended && data.summary ? data.summary : '';
          card.summary.hidden = !card.summary.textContent;
        }
        const chosen = data.selected === card.key;
        // La version déjà choisie reste cliquable : on y revient d'un clic après avoir comparé.
        card.vote.textContent = chosen ? 'Reprendre ma version ✓' : piano || cards.length > 1 ? 'Choisir cette version' : 'Choisir cette tablature';
        card.vote.classList.toggle('is-chosen', chosen);
        card.vote.hidden = (!piano && !data.token && !chosen) || Boolean(owned[card.key]);
        if (Object.keys(owned).length && !owned[card.key]) {
          // Another version is already paid for: this one is unlocked from here, for its whole song.
          // Abonné : rien à payer, on génère ; compte gratuit : on débloque.
          card.vote.textContent = (window.SongToSheetCurrentUser?.plan || 'free') === 'free'
            ? '🔒 Débloquer cette version en entier' : 'Générer cette version en entier';
          card.vote.classList.remove('is-chosen');
          card.vote.hidden = false;
          card.vote.disabled = saving;
        } else if (card === focused || cards.length === 1) card.vote.hidden = true; // Déjà ouverte : rien à valider.
        card.vote.disabled = chosen ? saving : (!piano && !data.token) || saving || card.listen.disabled;
      }
      showStatus(data);
      syncPicker();
    }

    function showStatus(data) {
      // Les conseils pour choisir n'ont de sens que dans la comparaison, pas sur la version ouverte.
      const comparing = !focused && cards.length > 1;
      const info = comparing && !data.selected && !data.votingUnavailable && !['close', 'uncertain'].includes(data.recommendationStatus);
      status.classList.toggle('is-info', info);
      status.textContent = data.selected ? (justVoted ? 'Ton choix a été enregistré.' : '') : !comparing ? '' :
        data.votingUnavailable ? 'Le vote est momentanément indisponible. Tu peux écouter les versions.' :
        data.recommendationStatus === 'close' ? (data.versions.some(version => version.recommended) ?
          'Versions très proches selon l’analyse audio : l’IA penche pour celle qui porte le badge. Écoute aussi l’autre.' :
          'Versions proches selon l’analyse audio. Écoute-les pour choisir.') :
        data.recommendationStatus === 'uncertain' ? 'Analyse audio incertaine. Écoute les versions pour choisir.' :
        piano && data.versions.some(version => version.recommended) ?
          (data.summary ? 'L’IA a écouté le morceau et comparé chaque version : la plus fidèle et jouable porte le badge.' :
            'Le badge indique la version qui se rapproche le plus du morceau selon l’analyse audio.') : '';
    }

    function display(data) {
      if (signal.aborted) return;
      if (!data.versions.length) {
        heading.hidden = true;
        status.textContent = piano ? 'Aucune partition à comparer.' : 'Aucune tablature à comparer.';
        return;
      }
      const single = data.versions.length === 1;
      if (single) heading.textContent = chosenTitle;
      const chords = piano ? null : add(root, 'details', 'guitar-chords');
      if (chords) {
        chords.hidden = true;
        add(chords, 'summary', '', 'Accords');
      }
      const diagrams = chords && add(chords, 'ul', 'guitar-chord-list');
      const showChords = () => {
        if (!chords) return;
        const shapes = (focused || (single ? cards[0] : null))?.chords || [];
        diagrams.replaceChildren(...shapes.map(chordDiagram));
        chords.hidden = !shapes.length;
        const label=chords.querySelector('summary');
        label.textContent=tr('Accords','Chords')+' · '+shapes.length;
        label.title=shapes.map(shape=>shape.name).join(' · ');
      };
      // Comparaison sur mobile : combien de versions, et un onglet par version.
      const intro = add(root, 'div', 'cmp-intro');
      add(intro, 'h2', '', `On a préparé ${data.versions.length} versions de ton morceau`);
      add(intro, 'p', '', 'Compare-les, écoute-les, puis garde celle qui te convient.');
      root.insertBefore(intro, heading);
      const tabs = add(root, 'div', 'cmp-tabs');
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', piano ? 'Versions de la partition' : 'Versions de la tablature');
      const grid = add(root, 'div', 'guitar-comparison-grid' + (piano ? ' piano-comparison-grid' : ''));
      grid.dataset.count = data.versions.length;
      const transport = add(bar || root, 'div', 'guitar-comparison-transport');
      if (!bar) root.insertBefore(transport, grid);
      const playButton = add(transport, 'button', 'score-play', '▶');
      playButton.type = 'button';
      playButton.disabled = true;
      const time = add(transport, 'span', 'score-time', '0:00');
      const seek = add(transport, 'input', '');
      seek.type = 'range';
      seek.min = 0;
      seek.max = job.preview_duration || job.duration || 0;
      seek.step = .01;
      seek.value = 0;
      seek.disabled = true;
      seek.setAttribute('aria-label', 'Position commune de lecture');
      const tools = add(bar || root, 'div', 'score-tools');
      if (!bar) root.insertBefore(tools, grid);
      // Sur mobile, ces outils s'ouvrent dans le panneau « Réglages » : chaque ligne porte son nom.
      add(tools, 'p', 'cmp-sheet-title', 'Réglages de lecture');
      const row = label => {
        const line = add(tools, 'div', 'cmp-row');
        add(line, 'span', 'cmp-row-label', label);
        return line;
      };
      const speed = add(row('Vitesse'), 'select', 'score-speed');
      speed.setAttribute('aria-label', 'Vitesse de lecture');
      for (const value of [.5, .75, 1, 1.25, 1.5]) {
        const option = add(speed, 'option', '', String(value).replace('.', ',') + '×');
        option.value = value;
        option.selected = value === 1;
      }
      speed.onchange = () => {
        for (const card of cards) {
          const control = card.element.querySelector('.sp-speed select');
          if (!control || control.disabled) continue;
          control.value = speed.value;
          control.dispatchEvent(new Event('change'));
        }
      };
      const mix = loadVocals ? add(row('Voix (chant)'), 'div', 'comparison-voice-mix') : null;
      const voice = mix ? add(mix, 'button', 'guitar-comparison-voice', 'Voix') : null;
      if (voice) {
        const slider = add(mix, 'input', '');
        slider.type = 'range';
        slider.min = 0;
        slider.max = 100;
        slider.step = 1;
        slider.value = 40;
        slider.hidden = true;
        slider.oninput = () => {
          voiceVolume = Number(slider.value) / 100;
          slider.setAttribute('aria-label', `Volume de la voix · ${slider.value} %`);
          slider.title = `Volume voix · ${slider.value} %`;
          active?.player.setVocalVolume(voiceVolume);
        };
        slider.oninput();
        showVoice = () => {
          voice.setAttribute('aria-pressed', String(voiceEnabled));
          const label = voiceEnabled ? 'Retirer la voix isolée' : 'Ajouter la voix isolée';
          voice.setAttribute('aria-label', label);
          voice.title = label + ' pendant l’écoute';
          slider.hidden = !voiceEnabled;
        };
        voice.type = 'button';
        showVoice();
        voice.onclick = async () => {
          voiceEnabled = !voiceEnabled;
          showVoice();
          try {
            if (voiceEnabled) await loadVocals();
            if (signal.aborted) return;
            active?.player.setVocalVolume(voiceVolume);
            await active?.player.setVocals(voiceEnabled);
          } catch {
            if (signal.aborted) return;
            voiceEnabled = false;
            showVoice();
            status.textContent = 'La piste voix est indisponible.';
          }
        };
      }
      const auditionPanel = audition(root,job,signal,piano,speed,seek,cards,
        ()=>({active,focused,position,voiceVolume}),mix?.parentElement);
      if(auditionPanel)transport.append(auditionPanel.graph);
      const en=document.documentElement.lang.startsWith('en');
      const tr=(fr,english)=>en?english:fr;
      const rewind=add(transport,'button','tb-rewind');
      rewind.type='button';
      rewind.title=tr('Revenir de 5 secondes','Back 5 seconds');
      rewind.setAttribute('aria-label',rewind.title);
      rewind.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4v5h5M3 9a9 9 0 1 1 0 6"/><path d="M14 9h-4v3h2a2 2 0 0 1 0 4h-2"/></svg>';
      rewind.onclick=()=>update(Math.max(0,position-5));
      transport.prepend(rewind);
      if(voice)voice.textContent=tr('Chant','Vocals');
      speed.title=tr('Vitesse de lecture','Playback speed');
      const back = add(tools, 'button', 'guitar-comparison-back', 'Comparer les versions');
      back.type = 'button';
      back.hidden = true;
      const closeSettings = add(tools, 'button', 'btn btn-primary cmp-sheet-close', 'Fermer');
      closeSettings.type = 'button';

      // Lecture sur mobile : la version et Apprendre en haut, le lecteur en bas, les réglages à part.
      const chosen = add(root, 'div', 'cmp-chosen');
      root.insertBefore(chosen, chords || grid);
      const variant=add(chosen,'select','tb-variant');
      variant.setAttribute('aria-label',tr('Changer de version','Switch version'));
      // Mobile native pickers can defer change until dismissal. Commit directly on tap.
      const picker=add(chosen,'details','tb-version-picker');
      const trigger=add(picker,'summary','');
      const selectedLabel=add(trigger,'span','');
      const choices=add(picker,'div','tb-version-list');
      function chooseVersion(next){
        if(!next?.available||next.listen.disabled||next===focused)return;
        const resume=Boolean(active);
        focusOption(next);
        if(resume)next.listen.onclick();
      }
      variant.onchange=()=>chooseVersion(cards.find(c=>c.key===variant.value));
      const chosenName = add(chosen,'span','cmp-chosen-name');
      const change=add(chosen,'button','cmp-change',tr('Comparer','Compare'));
      change.type='button';
      change.title=tr('Comparer les versions','Compare versions');
      change.onclick=()=>back.onclick();
      if(chords)chosen.append(chords);
      const analysis=add(chosen,'details','tb-analysis');
      add(analysis,'summary','',tr('Analyse IA','AI analysis'));
      const analysisBody=add(analysis,'div','tb-insights');
      const expand=add(chosen,'button','tb-focus');
      expand.type='button';
      function focusMode(enabled){
        root.classList.toggle('tb-reading',enabled);
        expand.setAttribute('aria-pressed',String(enabled));
        expand.title=enabled?tr('Afficher le menu','Show sidebar'):tr('Masquer le menu','Hide sidebar');
        expand.setAttribute('aria-label',expand.title);
        expand.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M'+(enabled?'13 9l3 3-3 3':'17 9l-3 3 3 3')+'"/></svg>';
      }
      focusMode(matchMedia('(min-width: 900px)').matches);
      expand.onclick=()=>focusMode(!root.classList.contains('tb-reading'));
      const panels=[picker,chords,analysis].filter(Boolean);
      document.addEventListener('click',event=>{
        for(const panel of panels)if(!panel.contains(event.target))panel.open=false;
      },{signal});
      const dock = add(root, 'div', 'cmp-dock');
      dock.dataset.coversBottom = '';
      const dockLearn = add(chosen, 'div', 'cmp-dock-learn');
      // Piano sur mobile : le clavier de la version choisie vit dans la barre du bas, visible pendant la lecture.
      const dockKeys = add(dock, 'div', 'cmp-dock-keys');
      const mobile = matchMedia('(max-width: 720px)');
      // Preserve button handlers, version and playback across breakpoint changes.
      const placeControls = () => {
        picker.open=false;
        picker.hidden=single||!mobile.matches;
        variant.hidden=single||mobile.matches;
        openSettings(false);
        if(auditionPanel){
          const parent=mobile.matches&&!root.classList.contains('is-picking')?dock:bar||root;
          if(auditionPanel.modes.parentElement!==parent)parent.prepend(auditionPanel.modes);
        }
        const current = focused || (single ? cards[0] : null);
        if(mobile.matches && current){
          tools.insertBefore(analysis,closeSettings);
          if(current.zoom)tools.insertBefore(current.zoom,analysis);
        }else{
          chosen.insertBefore(analysis,expand);
          if(current?.zoom)chosen.insertBefore(current.zoom,expand);
        }
        for (const card of cards) {
          const keys = card.keyboard ??= card.element.querySelector('.sp-keyboard');
          if (!keys) continue;
          card.keyboardHome ??= keys.parentElement;
          const docked = piano && mobile.matches && card === current;
          if (docked && keys.parentElement !== dockKeys) dockKeys.append(keys);
          else if (!docked && keys.parentElement !== card.keyboardHome) card.keyboardHome.prepend(keys);
        }
        root.classList.toggle('has-dock-keys', dockKeys.childElementCount > 0);
      };
      mobile.addEventListener('change', placeControls);
      signal.addEventListener('abort', () => mobile.removeEventListener('change', placeControls));
      if(window.ResizeObserver){
        const observer=new ResizeObserver(()=>{
          if(dock.offsetHeight)root.style.setProperty('--player-height',dock.offsetHeight+'px');
        });
        observer.observe(dock);
        signal.addEventListener('abort',()=>observer.disconnect());
      }
      const dockRow = add(dock, 'div', 'cmp-dock-row');
      const dockPlay = add(dockRow, 'button', 'cmp-dock-play');
      dockPlay.type = 'button';
      dockPlay.setAttribute('aria-label', 'Écouter');
      const dockIcon = add(dockPlay, 'span', 'cmp-listen-ico');
      dockIcon.setAttribute('aria-hidden', 'true');
      const dockTrack = add(dockRow, 'div', 'cmp-dock-track');
      const dockBar = add(dockTrack, 'div', 'cmp-dock-bar');
      dockBar.setAttribute('aria-hidden', 'true');
      const dockFill = add(dockBar, 'i', '');
      const dockSeek=add(dockTrack,'input','tb-dock-seek');
      dockSeek.type='range';dockSeek.min=0;dockSeek.step=.01;dockSeek.max=seek.max;
      dockSeek.setAttribute('aria-label',seek.getAttribute('aria-label'));
      dockSeek.oninput=()=>update(Number(dockSeek.value));
      const dockTimes = add(dockTrack, 'div', 'cmp-dock-times');
      const dockNow = add(dockTimes, 'span', '', '0:00');
      const dockEnd = add(dockTimes, 'span', '', '0:00');
      const settings = add(dockRow, 'button', 'cmp-dock-settings', 'Réglages');
      settings.type = 'button';
      settings.setAttribute('aria-haspopup', 'dialog');
      const backdrop = add(root, 'div', 'cmp-sheet-backdrop');
      const openSettings = open => {
        document.body.classList.toggle('cmp-settings-open', open);
        settings.setAttribute('aria-expanded',String(open));
        if(open)speed.focus({preventScroll:true});
        else analysis.open=false;
      };
      settings.onclick = () => openSettings(true);
      document.addEventListener('keydown',event=>{
        if(signal.aborted||root.closest('.hidden,[hidden]')||document.querySelector('dialog[open],.score-download[open]'))return;
        if(event.key==='Escape'){
          if(document.body.classList.contains('cmp-settings-open')){openSettings(false);settings.focus();return;}
          const opened=panels.find(p=>p.open);
          if(opened){opened.open=false;opened.querySelector('summary').focus();return;}
          focusMode(false);
        }
        if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.defaultPrevented||
           event.target.closest('input,textarea,select,button,a,summary,[contenteditable],[role="dialog"]')||
           document.body.matches('.cmp-settings-open,.sidebar-open')||root.classList.contains('is-picking'))return;
        if(event.code==='Space'){event.preventDefault();playButton.click();}
      },{signal});
      closeSettings.onclick = backdrop.onclick = () => {openSettings(false);settings.focus({preventScroll:true});};
      dockPlay.onclick = () => playButton.click();
      dockBar.onclick = event => {
        if (seek.disabled) return;
        const box = dockBar.getBoundingClientRect();
        update(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * Number(seek.max));
      };
      speed.addEventListener('change', () => {
        settings.textContent = speed.value === '1' ? 'Réglages' : `${speed.selectedOptions[0].textContent} · Réglages`;
      });

      const target = () => active || focused || cards.find(card => card.lastPlayed && card.available) ||
        cards.find(card => card.available && !card.badge.hidden) || cards.find(card => card.available);
      showPlay = () => {
        playButton.textContent = active ? '❚❚' : '▶';
        playButton.setAttribute('aria-label', active ? 'Mettre en pause' : 'Écouter');
        playButton.disabled = !cards.some(card => card.available && !card.listen.disabled);
        rewind.disabled=dockSeek.disabled=seek.disabled;
        for(const card of cards)card.choice.disabled=card.selector.disabled=!card.available||card.listen.disabled;
        dockPlay.disabled = playButton.disabled;
        dockPlay.setAttribute('aria-label', active ? 'Mettre en pause' : 'Écouter');
        dockIcon.classList.toggle('is-playing', Boolean(active));
        auditionPanel?.refresh();
        for (const card of cards) {
          card.listen.textContent = card === active ? 'Pause' : 'Écouter';
          card.bigListen.querySelector('strong').textContent = card === active ? 'Pause' : `Écouter « ${card.title} »`;
          card.bigListen.querySelector('.cmp-listen-ico').classList.toggle('is-playing', card === active);
          card.bigListen.disabled = card.listen.disabled;
          card.element.classList.toggle('is-playing', card === active);
        }
      };
      playButton.onclick = () => target()?.listen.onclick();
      const showDownloads = () => {
        if (!versionLinks || job.preview_limit) return;
        const shown = focused ? [focused] : cards.filter(card => card.available);
        versionLinks.replaceChildren();
        for (const card of shown) {
          add(versionLinks, 'h3', '', focused || single ? (piano ? 'Cette version' : 'Cette tablature') : card.title);
          for (const [label, hint, file] of [['MIDI', 'Pour un logiciel de musique', card.files.midi],
            ['MusicXML', 'Pour un éditeur de partitions', card.files.score]]) {
            const link = add(versionLinks, 'a', '');
            link.href = exportUrl(file);
            add(link, 'b', '', label);
            add(link, 'small', '', hint);
          }
        }
      };

      function focusOption(item, focus = false) {
        if (active && active !== item && item) {
          position = active.player.position();
          active.player.pause();
          active = null;
          cancelAnimationFrame(frame);
          update(position);
        }
        for (const card of cards) card.element.hidden = !card.available || Boolean(item && card !== item);
        grid.dataset.count = item ? 1 : cards.filter(card => card.available).length;
        grid.classList.toggle('is-focused', Boolean(item));
        heading.textContent = item || single ? chosenTitle : question;
        heading.hidden = Boolean(item) || single;
        root.classList.toggle('is-single', Boolean(item) || single);
        back.hidden = !item || single;
        focused = item;
        const picking = !item && cards.filter(card => card.available).length > 1;
        root.classList.toggle('is-picking', picking);
        // Comptes gratuits seulement : pendant le choix, la suite floutée informe sans vendre.
        // Un abonné garde ses boutons (« Générer la suite », « Voir le morceau entier »).
        root.classList.toggle('is-free', (window.SongToSheetCurrentUser?.plan || 'free') === 'free');
        document.body.classList.toggle('cmp-picking', picking);
        document.body.classList.toggle('cmp-playing', !picking);
        const current = item || (single ? cards[0] : null);
        if(current){
          variant.value=current.key;
          selectedLabel.textContent=current.selector.textContent;
          trigger.setAttribute('aria-label',variant.getAttribute('aria-label')+' · '+selectedLabel.textContent);
          for(const card of cards)card.choice.setAttribute('aria-pressed',String(card===current));
          chosenName.textContent=single?(piano?tr('Partition','Score'):tr('Tablature','Tab')):
            data.selected===current.key?tr('Mon choix','My choice'):current.badge.hidden?'':tr('Recommandée','Recommended');
          chosenName.hidden=!chosenName.textContent;
          analysisBody.replaceChildren();
          const criteria=current.element.querySelector('.piano-option-criteria');
          if(criteria)add(analysisBody,'p','',criteria.textContent);
          if(current.files.hint)add(analysisBody,'p','',current.files.hint);
          if(data.summary&&!current.badge.hidden)add(analysisBody,'p','',data.summary);
          if(!piano&&window.SongToSheetCurrentUser?.role==='admin'&&current.files.technology)
            add(analysisBody,'p','','Moteur · '+current.files.technology);
          analysis.hidden=!analysisBody.childElementCount;
          if(!analysis.hidden)add(analysisBody,'small','',tr('Estimations automatiques. Fie-toi aussi à ton écoute.','Automatic estimates. Trust your ears too.'));
        }
        for(const panel of panels)panel.open=false;
        for(const card of cards){
          const home=card.element.querySelector('.sp-zoom-row');
          card.zoom ??= home?.querySelector('.sp-zoom');
          if(!card.zoom)continue;
          if(card!==current&&home&&card.zoom.parentElement!==home)home.append(card.zoom);
        }
        if(picking)focusMode(false);
        chosen.hidden = !current;
        change.hidden = !item || single;
        const learnLink = document.querySelector('.score-bar .score-learn');
        dockLearn.replaceChildren();
        if (learnLink) {
          const link = learnLink.cloneNode(false);
          link.className = 'btn cmp-dock-learn-btn';
          link.textContent = tr('Apprendre','Practice');
          dockLearn.append(link);
        }
        placeControls();
        decorate(data);
        if (!piano) for (const card of cards) card.player?.setZoom((item || single) && matchMedia('(min-width: 900px)').matches ? 1.3 : 1);
        showChords();
        showDownloads();
        showPlay();
        if (focus) {
          playButton.focus({preventScroll:true});
          root.closest('.app-scroll')?.scrollTo({top:0});
        }
      }
      back.onclick = () => {justVoted = false;focusOption(null);heading.tabIndex = -1;heading.focus({preventScroll:true});};

      function update(value, source) {
        position = value;
        auditionPanel?.update(value);
        time.textContent = `${formatTime(position)} / ${formatTime(Number(seek.max))}`;
        seek.value = position;
        dockFill.style.width = `${Number(seek.max) ? Math.min(100, position / Number(seek.max) * 100) : 0}%`;
        dockSeek.max=seek.max;dockSeek.value=position;
        dockNow.textContent = formatTime(position);
        dockEnd.textContent = formatTime(Number(seek.max));
        for (const card of cards) if (card !== source) card.player.seek(position);
      }
      function sync() {
        if (!active) return;
        update(active.player.position(), active);
        if (active.player.playing()) frame = requestAnimationFrame(sync);
        else {
          active = null;
          showPlay();
        }
      }
      seek.oninput = () => update(Number(seek.value));

      for (const [index, version] of data.versions.entries()) {
        const card = add(grid, 'article', 'guitar-option');
        const header = add(card, 'header', 'guitar-option-header');
        const title = piano ? version.label : single ? 'Tablature' : `Option ${index + 1}`;
        const technology = window.SongToSheetCurrentUser?.role === 'admin' && !piano ? version.technology : null;
        add(header, 'h3', '', technology ? `${title} · ${technology}` : title);
        const badge = add(header, 'span', 'guitar-option-badge', 'Recommandé');
        const listen = add(header, 'button', 'btn btn-outline', 'Écouter');
        listen.type = 'button';
        listen.disabled = true;
        let summary = null;
        if (piano) {
          if (version.hint) add(card, 'p', 'piano-option-hint', version.hint);
          const measured = version.criteria || {};
          const parts = [['melody', 'Mélodie'], ['harmony', 'Accords'], ['rhythm', 'Rythme'], ['playability', 'Jouabilité']]
            .filter(([name]) => Number.isInteger(measured[name]))
            .map(([name, label]) => `${label} ${measured[name]} %`);
          // Overall fidelity to the recording first: the number the AI ranks the versions on.
          if (Number.isInteger(version.fidelity)) parts.unshift(`Fidélité ${version.fidelity} %`);
          if (parts.length) {
            const row = add(card, 'p', 'piano-option-criteria', parts.join(' · '));
            row.title = 'Mesures de l’analyse audio comparée au morceau original';
          }
          summary = add(card, 'p', 'piano-option-ai', '');
          summary.hidden = true;
        } else if (Number.isInteger(version.fidelity)) {
          // Guitar judge v2: fidelity to the recording, then what it is made of.
          const measured = version.criteria || {};
          const parts = [`Fidélité ${version.fidelity} %`, ...[['harmony', 'Accords'], ['rhythm', 'Rythme']]
            .filter(([name]) => Number.isInteger(measured[name]))
            .map(([name, label]) => `${label} ${measured[name]} %`)];
          const row = add(card, 'p', 'piano-option-criteria', parts.join(' · '));
          row.title = 'Mesures de l’analyse audio comparée au morceau original';
        }
        const measuredAll = version.criteria || {};
        const fidelity = Number.isInteger(version.fidelity) ? version.fidelity : null;
        if (fidelity !== null || Number.isInteger(measuredAll.playability)) {
          const meters = add(card, 'dl', 'cmp-meters');
          if (fidelity !== null) meter(meters, 'Fidèle à l’original', fidelity);
          if (Number.isInteger(measuredAll.playability)) meter(meters, 'Facile à jouer', measuredAll.playability);
        }
        const bigListen = add(card, 'button', 'cmp-listen');
        bigListen.type = 'button';
        bigListen.disabled = true;
        add(bigListen, 'span', 'cmp-listen-ico').setAttribute('aria-hidden', 'true');
        const listenText = add(bigListen, 'span', 'cmp-listen-text');
        add(listenText, 'strong', '', `Écouter « ${title} »`);
        add(listenText, 'small', '', 'Écoute avant de choisir');
        const tab = add(tabs, 'button', 'cmp-tab');
        tab.type = 'button';
        tab.setAttribute('role', 'tab');
        if (version.recommended) add(tab, 'span', 'cmp-tab-star', version.recommendation_source === 'ai' ? '★ IA' : '★');
        add(tab, 'b', '', title);
        const hintText = tabHint(version.key);
        if (technology) add(tab, 'small', '', technology);
        else if (hintText) add(tab, 'small', '', hintText);
        const score = add(card, 'section', 'score-player guitar-option-player');
        const vote = add(card, 'button', 'btn btn-primary guitar-option-vote', 'Choisir cette version');
        vote.type = 'button';
        const fullId = owned[version.key];
        if (fullId) {
          // The version already paid for: open its whole song instead of the 30 s preview.
          card.classList.add('is-complete');
          const done = fullStatus(fullId) === 'completed';
          header.insertBefore(add(header, 'span', 'guitar-option-full', done ? 'Morceau entier ✓' : 'Morceau entier en cours'), listen);
          const open = add(card, 'a', 'btn btn-primary guitar-option-open', done ? 'Ouvrir le morceau entier' : 'Suivre la génération');
          open.href = '/app/' + encodeURIComponent(fullId);
          open.dataset.openJob = fullId;
        }
        const label=piano?title:'Version '+(index+1)+(hintText?' · '+hintText:'');
        const selector=add(variant,'option','',label);
        selector.value=version.key;
        const choice=add(choices,'button','tb-version-choice',label);
        choice.type='button';
        choice.disabled=true;
        const item = {choice,selector,key: version.key, element:card, badge, listen, vote, title, files: version, player: null, summary, bigListen, tab};
        choice.onclick=()=>{
          picker.open=false;
          chooseVersion(item);
          trigger.focus({preventScroll:true});
        };
        bigListen.onclick = () => listen.onclick();
        tab.onclick = () => showTab(item);
        cards.push(item);
        item.player = window.SongToSheetPlayer.mount(score, {
          studioJob:job,studioSeek:value=>update(value),scoreUrl: exportUrl(version.score), midiUrl: exportUrl(version.midi),
          instrument: job.instrument, guitarSound: job.guitar_sound, sourceDuration: job.duration, previewDuration: job.preview_duration, excerpt: Boolean(job.preview_limit && job.excerpt),
          preferTab: !piano, soloSustain: version.key.startsWith('solo-'),
          accompaniment: /^(held|rhythm)-/.test(version.key), comparison: piano || !single, loadVocals,
          onPreviewEnd: cta => window.SongToSheetPreviewEnded?.(job.id, cta),
          onPreviewPause: cta => window.SongToSheetPreviewPaused?.(job.id, cta),
          onNotation: piano ? undefined : function(source) {
            if (item.chords) return;
            item.chords = readChords(source);
            if (focused === item || single) showChords();
          },
          onReady(duration) {
            if (!duration) return;
            listen.disabled = false;
            bigListen.disabled = false;
            seek.disabled = false;
            seek.max = Math.max(Number(seek.max), duration);
            item.player.seek(position);
            const control=card.querySelector('.sp-speed select');
            if(control&&control.value!==speed.value){
              control.value=speed.value;
              control.dispatchEvent(new Event('change'));
            }
            decorate(data);
            showPlay();
          },
        });
        listen.onclick = async () => {
          const same = active === item;
          if (active) {
            position = active.player.position();
            active.player.pause();
          }
          cancelAnimationFrame(frame);
          active = same ? null : item;
          showPlay();
          if (same) {
            update(position);
            // Pause volontaire d'une version (hors choix de version : la page vérifie) : même règle que le lecteur seul.
            if (position >= 3) window.SongToSheetPreviewPaused?.(job.id, item.element.querySelector('.sp-lock-cta'));
            return;
          }
          for (const card of cards) card.lastPlayed = card === item;
          item.player.seek(position);
          item.player.setVocalVolume(auditionPanel?.volume(voiceVolume) ?? voiceVolume);
          const vocals = item.player.setVocals(voiceEnabled).catch(() => {
            if (signal.aborted || active !== item || !voice) return;
            voiceEnabled = false;
            showVoice();
            status.textContent = 'La piste voix est indisponible.';
          });
          await item.player.play();
          await vocals;
          if (!signal.aborted && active === item) sync();
        };
        // quiet: the unlock dialog is opening, so the page does not rearrange behind it.
        const choose = async ({quiet = false} = {}) => {
          if ((!piano && !token) || saving) return;
          saving = true;
          decorate(data);
          try {
            const result = await post('/api/track', {
              action: piano ? 'piano_choice' : 'guitar_vote', id: job.id, token, choice: version.key
            });
            if (!signal.aborted) {Object.assign(data, result);justVoted = !quiet;}
          } catch (error) {
            if (!signal.aborted) {
              saving = false;
              decorate(data);
              status.textContent = error.message;
            }
            return;
          }
          saving = false;
          if (!signal.aborted) {
            decorate(data);
            const selected = cards.find(card => card.key === data.selected);
            if (selected && !quiet) focusOption(selected, true);
          }
        };
        vote.onclick = () => {
          const lock = Object.keys(owned).length && !owned[version.key] && card.querySelector('.sp-lock-cta');
          if (lock) lock.click();
          else if (data.selected === version.key) focusOption(item, true);
          else choose();
        };
        // Unlocking a version from its own card is the clearest choice there is: it counts as
        // choosing that version (like downloading the take you prefer), then the unlock opens.
        card.addEventListener('click', event => {
          if (!event.target.closest('.sp-lock-cta') || data.selected === version.key) return;
          choose({quiet: true});
        }, true);
        // The lock's button acts on this version: unlock it (free) or generate its whole song (paid).
        const unlockLabel = card.querySelector('.sp-lock-cta');
        if (unlockLabel) {
          unlockLabel.dataset.variant = version.key;
          if (data.versions.length > 1) unlockLabel.dataset.freeLabel = 'Débloquer cette version';
          unlockLabel.dataset.paidLabel = job.full_jobs?.[version.key] ? 'Voir le morceau entier' : 'Générer la suite';
        }
      }
      // Mobile : une seule action, toujours visible, pour la version affichée.
      const cta = add(root, 'div', 'cmp-cta');
      const ctaButton = add(cta, 'button', 'btn btn-primary');
      ctaButton.type = 'button';
      const ctaNote = add(cta, 'p', '', 'Tu pourras changer de version à tout moment.');
      let shown = null;
      const primary = card => card.element.querySelector('.guitar-option-open') || card.vote;
      // La version déjà choisie : on y retourne simplement.
      const isChosen = card => data.selected === card.key && !Object.keys(owned).length;
      ctaButton.onclick = () => shown && (isChosen(shown) ? focusOption(shown, true) : primary(shown).click());
      function showTab(item, scroll = true) {
        if (!item) return;
        if (active && active !== item) {
          position = active.player.position();
          active.player.pause();
          active = null;
          cancelAnimationFrame(frame);
          update(position);
          showPlay();
        }
        shown = item;
        syncPicker();
        if (scroll) item.tab.scrollIntoView({block:'nearest', inline:'center', behavior:'smooth'});
      }
      syncPicker = () => {
        const available = cards.filter(card => card.available);
        if (!shown || !shown.available) shown = available.find(card => card.key === data.selected) ||
          available.find(card => !card.badge.hidden) || available[0] || null;
        for (const card of cards) {
          card.tab.hidden = !card.available;
          card.tab.setAttribute('aria-selected', String(card === shown));
          card.element.classList.toggle('is-tab-hidden', card !== shown);
        }
        tabs.hidden = available.length < 2;
        if (!shown) { cta.hidden = true; return; }
        const action = primary(shown);
        const label = action.textContent;
        const back = isChosen(shown);
        ctaButton.textContent = back || /^Choisir/.test(label) ? `Continuer avec « ${shown.title} »` : label;
        ctaButton.disabled = !back && action.disabled;
        cta.hidden = !back && action.hidden;
        ctaNote.hidden = Object.keys(owned).length > 0;
      };
      if(!single){
        const compare=add(choices,'button','tb-version-compare',change.title);
        compare.type='button';
        compare.onclick=()=>{picker.open=false;back.onclick();};
      }
      update(0);
      decorate(data);
      const opened = cards.find(card => card.key === defaultVersion(data));
      // Once a whole song exists, this page is the overview: every version, the paid one marked.
      focusOption(Object.keys(owned).length ? null : opened || null);
    }

    if (piano) display({
      versions: job.piano_versions.map(version => ({...version, recommendation_source: 'ai'})),
      selected: job.piano_choice,
      recommendationStatus: job.piano_recommendation_status,
      summary: job.piano_recommendation_summary
    });
    else api(`/api/track?id=${encodeURIComponent(job.id)}&comparison=1`, {signal}).then(display).catch(() => {
      if (!signal.aborted) status.textContent = 'Comparaison indisponible. Actualise cette page pour réessayer.';
    });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      for (const card of cards) card.player?.();
      bar?.replaceChildren();
      versionLinks?.replaceChildren();
      document.body.classList.remove('cmp-picking', 'cmp-playing', 'cmp-settings-open');
      root.remove();
    };
  }

  window.SongToSheetGuitarComparison = {mount, defaultVersion};
})();
