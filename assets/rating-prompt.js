(() => {
  'use strict';
  const EN=()=>window.TablurioI18n?.lang==='en';
  const T=(fr,en)=>EN()?en:fr;
  const pick=value=>value&&typeof value==='object'?(EN()?value.en:value.fr):value;
  const bucketOf=score=>score<=2?'low':score===3?'mid':'high';
  const doneKey=job=>`tb_rated_${job}`;
  const isDone=job=>{try{return localStorage.getItem(doneKey(job))==='1';}catch{return false;}};
  const markDone=job=>{try{localStorage.setItem(doneKey(job),'1');}catch{}};

  async function api(url,options){
    const response=await fetch(url,{credentials:'same-origin',...options});
    if(!response.ok)throw new Error(String(response.status));
    return response.json();
  }

  function rating({questions,preview},job){
    const box=document.createElement('div');
    box.className='tb-rating';
    const label=preview?T('Test admin','Admin test'):T('Noter le rendu','Rate this result');
    box.innerHTML=`<span class="rate-label">${label}</span>
      <div class="rate-stars" role="group" aria-label="${label}">
        ${[1,2,3,4,5].map(n=>`<button type="button" data-score="${n}" aria-pressed="false" aria-label="${n} ${T('sur 5 étoiles','out of 5 stars')}">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 15 8.5 22 9.4 16.9 14.4 18.2 21.5 12 18 5.8 21.5 7.1 14.4 2 9.4 9 8.5Z"/></svg></button>`).join('')}
      </div>
      <span class="rate-status" role="status"></span>
      <form class="rate-more" popover="auto" aria-labelledby="rate-question" novalidate>
        <button type="button" data-rate-close aria-label="${T('Fermer','Close')}">×</button>
        <p class="rate-q" id="rate-question"></p>
        <div class="rate-chips"></div>
        <textarea class="rate-comment" rows="2" maxlength="600" aria-label="${T('Commentaire (facultatif)','Comment (optional)')}"></textarea>
        <div class="rate-actions"><button type="button" class="btn btn-outline" data-rate-skip>${T('C’est tout','That’s all')}</button><button type="submit" class="btn btn-primary">${T('Envoyer','Send')}</button></div>
        <p class="rate-error" role="status"></p>
      </form>`;
    const stars=[...box.querySelectorAll('[data-score]')],more=box.querySelector('form'),chips=box.querySelector('.rate-chips');
    const status=box.querySelector('.rate-status'),error=more.querySelector('.rate-error');
    let score=0,bucket=null,queue=Promise.resolve();
    function save(payload){
      if(preview)return Promise.resolve();
      const request=queue.then(()=>api('/api/auth/rating',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({job,trigger:'score_view',lang:EN()?'en':'fr',...payload})}));
      queue=request.catch(()=>{});
      return request;
    }
    function position(){
      const r=box.getBoundingClientRect();
      more.style.left=Math.max(10,Math.min(innerWidth-more.offsetWidth-10,r.right-more.offsetWidth))+'px';
      more.style.top=Math.max(10,Math.min(innerHeight-more.offsetHeight-10,r.bottom+6))+'px';
    }
    more.addEventListener('toggle',()=>{
      if(more.matches(':popover-open'))window.addEventListener('resize',position);
      else window.removeEventListener('resize',position);
    });
    function paint(value){
      for(const star of stars)star.classList.toggle('filled',Number(star.dataset.score)<=value);
    }
    function choose(value){
      if(more.querySelector('[type=submit]').disabled)return;
      score=value;
      paint(value);
      stars.forEach(star=>star.setAttribute('aria-pressed',String(Number(star.dataset.score)===score)));
      error.textContent=status.textContent='';
      save({score}).then(()=>{
        if(!preview)markDone(job);
        if(score===value)status.textContent='';
      }).catch(()=>{
        if(score!==value)return;
        status.textContent=T('Réessayer','Retry');
        error.textContent=T('Note non enregistrée. Réessaie avec Envoyer.','Rating not saved. Try Send again.');
      });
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
      if(!more.matches(':popover-open'))more.showPopover();
      position();
    }
    for(const star of stars){
      const n=Number(star.dataset.score);
      star.onclick=()=>choose(n);
      star.onpointerenter=e=>{if(!star.disabled&&e.pointerType==='mouse')paint(n);};
      star.onfocus=()=>paint(n);
      star.onblur=()=>paint(score);
    }
    box.querySelector('.rate-stars').onpointerleave=()=>paint(score);
    more.querySelector('[data-rate-close]').onclick=()=>more.hidePopover();
    more.querySelector('[data-rate-skip]').onclick=()=>more.hidePopover();
    more.onsubmit=async event=>{
      event.preventDefault();
      const send=more.querySelector('[type=submit]');
      if(!score||send.disabled)return;
      send.disabled=true;
      try{
        await save({score,reasons:[...chips.querySelectorAll('input:checked')].map(input=>input.value),comment:box.querySelector('.rate-comment').value});
        if(!preview)markDone(job);
        more.hidePopover();
        box.querySelector('.rate-label').textContent=T('Merci !','Thanks!');
        stars.forEach(star=>star.disabled=true);
        error.textContent=status.textContent='';
      }catch{
        send.disabled=false;
        error.textContent=T('Envoi impossible. Réessaie.','Could not send. Try again.');
      }
    };
    save({shown:true}).catch(()=>{});
    return box;
  }

  let user,current,observer;
  const mobile=matchMedia('(max-width: 960px)');
  function sync(){
    const header=document.getElementById('track-result-summary');
    // La génération peut finir sans remplacer le conteneur de chargement.
    if(header)observer?.observe(header,{childList:true,attributes:true,attributeFilter:['class','data-job']});
    const job=header?.classList.contains('score-bar')?header.dataset.job:null;
    if(current?.header!==header||current?.job!==job){
      current?.box?.remove();
      current=null;
    }
    if(!job||!user)return;
    if(!current){
      const state=current={header,job};
      const admin=user.role==='admin';
      if(!admin&&isDone(job))return;
      api('/api/auth/rating?'+(admin?'preview=1':'job='+encodeURIComponent(job))).then(data=>{
        if(current!==state||!header.isConnected||!data.prompt||admin&&!data.preview)return;
        state.box=rating(data,job);
        sync();
      }).catch(()=>{if(current===state)current=null;});
    }
    const box=current?.box;
    if(!box)return;
    if(mobile.matches){
      if(header.nextElementSibling!==box)header.after(box);
    }else{
      const title=header.querySelector('.score-bar-title');
      if(title&&title.nextElementSibling!==box)title.after(box);
    }
  }
  function check(account){
    if(user?.role!==account?.role){current?.box?.remove();current=null;}
    user=account;
    if(user?.role==='admin'&&new URLSearchParams(location.search).has('noter')&&/^\/app\/?$/.test(location.pathname)){
      api('/api/auth/rating?preview=1').then(data=>{
        if(data.prompt?.job)location.replace(`/app/${data.prompt.job}?noter`);
      }).catch(()=>{});
      return;
    }
    const content=document.getElementById('result-content');
    if(!content)return;
    if(!observer){
      observer=new MutationObserver(sync);
      observer.observe(content,{childList:true});
      mobile.addEventListener('change',sync);
    }
    sync();
  }
  window.TablurioRating={check,moment:sync};
})();
