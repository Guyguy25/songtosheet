/* Tablurio — « Tu notes cette partition ? », dans la page (plus de pop-up).
 * Demandée juste après le moment de valeur :
 *   - listen_end : l'aperçu vient d'être écouté jusqu'au bout (appelé par index.html) ;
 *   - pdf        : le PDF vient d'être téléchargé ou ouvert pour l'impression.
 * Un clic sur un emoji suffit (la note est gardée tout de suite). Les questions sur le pourquoi
 * ne s'ouvrent qu'ensuite, pour ceux qui ont noté. Une seule demande par morceau (versions comprises),
 * jamais sur le compte admin. Aperçu admin : /app?noter (rien n'est enregistré).
 */
(() => {
  'use strict';
  const EN=()=>window.TablurioI18n?.lang==='en';
  const T=(fr,en)=>EN()?en:fr;
  const pick=value=>value&&typeof value==='object'?(EN()?value.en:value.fr):value;
  const FACES=[
    ['😣','Très décevant','Very disappointing'],
    ['😕','Bof','Meh'],
    ['🙂','Correct','Okay'],
    ['😃','Très bien','Very good'],
    ['🤩','Parfait !','Perfect!']
  ];
  const bucketOf=score=>score<=2?'low':score===3?'mid':'high';
  const THANKS={
    low:['Merci, c’est noté. Essaie aussi une autre version du morceau : certaines technos s’en sortent mieux selon les sons.','Thanks, noted. Also try another version of the song: some engines do better on some songs.'],
    mid:['Merci ! Ta réponse nous dit quoi améliorer en premier.','Thanks! Your answer tells us what to improve first.'],
    high:['Merci, ça fait plaisir ! Bonne session de jeu.','Thanks, that means a lot! Have a great practice session.']
  };
  const asked=new Set(); // morceaux déjà proposés sur cette page
  const doneKey=job=>`tb_rated_${job}`;
  const isDone=job=>{try{return localStorage.getItem(doneKey(job))==='1';}catch{return false;}};
  const markDone=job=>{try{localStorage.setItem(doneKey(job),'1');}catch{}};

  async function api(url,options){
    const response=await fetch(url,{credentials:'same-origin',...options});
    if(!response.ok)throw new Error(String(response.status));
    return response.json();
  }

  // Sous le lecteur (ou sous toute la comparaison des versions), jamais au milieu d'une carte de version.
  function anchorFrom(element){
    const page=document.getElementById('result-content');
    return element?.closest?.('#guitar-comparison')||element?.closest?.('.score-player')
      ||page?.querySelector('#guitar-comparison,#score-player')||document.getElementById('track-result-summary');
  }

  function card({prompt,questions,preview},trigger){
    const box=document.createElement('section');
    box.className='rate-inline';
    box.setAttribute('aria-label',T('Noter cette partition','Rate this sheet music'));
    const question=trigger==='pdf'
      ?T('Ta partition est téléchargée. Tu la notes comment ?','Your sheet music is downloaded. How would you rate it?')
      :T('Alors, ce que tu viens d’écouter, ça donne quoi ?','So, how did what you just heard sound?');
    box.innerHTML=`<button type="button" class="rate-inline-close" data-rate-close aria-label="${T('Pas maintenant','Not now')}" title="${T('Pas maintenant','Not now')}">×</button>
      <div class="rate-inline-head"><span class="rate-inline-icon" aria-hidden="true">🎼</span>
        <div><p class="rate-inline-q">${question}${preview?` <b class="rate-inline-admin">${T('aperçu admin','admin preview')}</b>`:''}</p><small class="rate-inline-song"></small></div></div>
      <div class="rate-faces" role="radiogroup" aria-label="${T('Note de 1 à 5','Rating from 1 to 5')}">
        ${FACES.map(([emoji,fr,en],index)=>`<button type="button" class="rate-face" role="radio" aria-checked="false" data-score="${index+1}" title="${EN()?en:fr}">
          <span aria-hidden="true">${emoji}</span><small>${EN()?en:fr}</small></button>`).join('')}
      </div>
      <form class="rate-more" hidden novalidate>
        <p class="rate-q"></p>
        <div class="rate-chips"></div>
        <textarea class="rate-comment" rows="2" maxlength="600" aria-label="${T('Commentaire (facultatif)','Comment (optional)')}"></textarea>
        <div class="rate-actions"><button type="button" class="btn btn-outline" data-rate-skip>${T('C’est tout','That’s all')}</button><button type="submit" class="btn btn-primary">${T('Envoyer','Send')}</button></div>
        <p class="rate-error" role="status"></p>
      </form>
      <p class="rate-thanks" hidden role="status"></p>`;
    box.querySelector('.rate-inline-song').textContent=prompt.title||'';

    const faces=[...box.querySelectorAll('.rate-face')],more=box.querySelector('.rate-more'),chips=box.querySelector('.rate-chips');
    let score=0,bucket=null;
    const save=payload=>preview||!prompt.job?Promise.resolve():api('/api/auth/rating',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({job:prompt.job,trigger,lang:EN()?'en':'fr',...payload})});

    function thanks(){
      markDone(prompt.job);
      const line=box.querySelector('.rate-thanks');
      line.textContent=`${FACES[score-1]?.[0]||'🎶'} ${pick({fr:THANKS[bucket||'high'][0],en:THANKS[bucket||'high'][1]})}`;
      more.hidden=true;box.querySelector('.rate-faces').hidden=true;box.querySelector('.rate-inline-head').hidden=true;
      box.querySelector('.rate-inline-close').hidden=true;
      line.hidden=false;box.classList.add('is-done');
      setTimeout(()=>{box.classList.add('is-leaving');setTimeout(()=>box.remove(),400);},6000);
    }

    function choose(value){
      score=value;
      faces.forEach(face=>{const on=Number(face.dataset.score)===value;face.setAttribute('aria-checked',String(on));face.classList.toggle('on',on);});
      box.dataset.mood=bucketOf(value);
      // Un clic suffit : la note est gardée tout de suite, même sans répondre à la suite.
      save({score}).catch(()=>{});
      markDone(prompt.job);
      const next=bucketOf(value);
      if(next!==bucket){
        bucket=next;
        const set=questions[bucket];
        box.querySelector('.rate-q').textContent=`${pick(set.title)} ${T('(facultatif)','(optional)')}`;
        box.querySelector('.rate-comment').placeholder=pick(set.placeholder);
        chips.replaceChildren(...Object.entries(set.reasons).map(([id,label])=>{
          const chip=document.createElement('label');chip.className='rate-chip';
          const input=document.createElement('input');input.type='checkbox';input.value=id;
          const text=document.createElement('span');text.textContent=pick(label);
          chip.append(input,text);return chip;
        }));
      }
      more.hidden=false;
    }
    faces.forEach(face=>face.addEventListener('click',()=>choose(Number(face.dataset.score))));

    more.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!score)return;
      const send=more.querySelector('[type=submit]');send.disabled=true;
      try{
        await save({score,reasons:[...chips.querySelectorAll('input:checked')].map(input=>input.value),comment:box.querySelector('.rate-comment').value});
        thanks();
      }catch{
        send.disabled=false;
        box.querySelector('.rate-error').textContent=T('Impossible d’envoyer pour l’instant. Réessaie.','Couldn’t send right now. Try again.');
      }
    });
    box.addEventListener('click',event=>{
      if(event.target.closest('[data-rate-skip]'))return thanks();
      if(!event.target.closest('[data-rate-close]'))return;
      // Fermé sans note : ce morceau ne sera plus proposé.
      if(!score)save({dismiss:true}).catch(()=>{});
      markDone(prompt.job);
      box.remove();
    });
    save({shown:true}).catch(()=>{});
    return box;
  }

  /** Moment de valeur sur une génération : propose la note dans la page, une fois par morceau. */
  async function moment(job,trigger,element){
    if(!job||asked.has(job)||isDone(job))return;
    asked.add(job);
    try{
      const data=await api('/api/auth/rating?job='+encodeURIComponent(job));
      if(!data.prompt)return;
      const anchor=anchorFrom(element);
      if(!anchor?.isConnected||document.querySelector('.rate-inline'))return;
      const box=card(data,trigger);
      anchor.after(box);
      if(trigger==='pdf')box.scrollIntoView({behavior:'smooth',block:'nearest'});
    }catch{}
  }

  // Téléchargement ou impression du PDF depuis l'écran partition.
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a[href]');
    if(!link||!link.closest('#result-page'))return;
    const href=link.getAttribute('href')||'';
    const match=href.match(/[?&]id=([a-f0-9]{24})&(?:amp;)?download=pdf\b/i)||href.match(/\/api\/jobs\/([a-f0-9]{24})\/download\/pdf\b/i)
      ||href.match(/imprimer\.html\?id=([a-f0-9]{24})/i);
    if(match)setTimeout(()=>moment(match[1],'pdf',null),1500);
  },true);

  // Aperçu admin : /app?noter ouvre la dernière partition, avec la demande de note affichée (rien n'est enregistré).
  async function check(user){
    if(user?.role!=='admin'||!new URLSearchParams(location.search).has('noter'))return;
    try{
      const data=await api('/api/auth/rating?preview=1');
      if(/^\/app\/?$/.test(location.pathname)){
        if(data.prompt?.job)location.replace(`/app/${data.prompt.job}?noter`);
        return;
      }
      let tries=0;
      const show=()=>{
        const anchor=anchorFrom(null);
        if(!anchor||!document.querySelector('#result-content .score-player,#result-content #guitar-comparison')){if(++tries<20)setTimeout(show,700);return;}
        if(!document.querySelector('.rate-inline'))anchor.after(card(data,'listen_end'));
      };
      show();
    }catch{}
  }
  window.TablurioRating={check,moment};
})();
