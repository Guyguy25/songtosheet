const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../assets/guitar-result-comparison.js'),'utf8');
class Element {
  constructor(tag){
    this.tag=tag;this.className='';this.children=[];this.dataset={};this.style={};
    const list=()=>new Set(this.className.split(' '));
    this.classList={contains:k=>list().has(k),toggle:(k,on)=>{let l=list();on?l.add(k):l.delete(k);this.className=[...l].join(' ')},add:k=>this.classList.toggle(k,true),remove:k=>this.classList.toggle(k,false)};
  }
  cloneNode(){const copy=new Element(this.tag);copy.dataset={...this.dataset};return copy}
  get childElementCount(){return this.children.length}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this)}
  append(...nodes){for(const node of nodes)this.insertBefore(node,null)}
  prepend(node){this.insertBefore(node,this.children[0])}
  insertBefore(node,ref){node.remove();node.parentElement=this;this.children.splice(ref?this.children.indexOf(ref):this.children.length,0,node)}
  replaceChildren(...nodes){this.children=[];this.append(...nodes)}
  setAttribute(k,v){this[k]=v}
  getAttribute(k){return this[k]}
  addEventListener(){}
  closest(){return null}
  focus(){}
  click(){if(!this.disabled)return this.onclick?.()}
  querySelector(q){
    for(const node of this.children){
      if(node.classList.contains(q.slice(1))||node.tag===q)return node;
      const child=node.querySelector(q);if(child)return child;
    }
    return null;
  }
}
for(const instrument of ['piano','guitare'])for(const mobile of [false,true])for(const original of [false,true]){
 test(instrument+' result controls '+(mobile?'mobile':'desktop')+(original?' with original':' score only'),async()=>{
  const ready=[],players=[],bar=new Element('bar'),root=new Element('root');
  const learn=new Element('a');learn.dataset.learn='x';
  const document={body:new Element('body'),documentElement:{lang:'fr'},getElementById:k=>k==='score-bar-controls'?bar:null,querySelector:q=>q==='.score-bar .score-learn'?learn:null,createElement:t=>new Element(t),addEventListener(){}};
  const window={SongToSheetPlayer:{mount(el,config){
    const home=new Element('div'),zoom=new Element('div');home.className='sp-zoom-row';zoom.className='sp-zoom';el.append(home);home.append(zoom);
    let pos=0,on=false;
    const player=Object.assign(()=>{},{setZoom(){},pause(){on=false},play(){on=true},position:()=>pos,playing:()=>on,seek(v){pos=v},setVocalVolume(){},setVocals:async()=>{}});
    ready.push(()=>config.onReady(30));players.push(player);return player;
  }}};
  class Audio{
    load(){if(this.src)this.oncanplay?.()}
    play(){this.paused=false;return Promise.resolve()}
    pause(){this.paused=true}
    removeAttribute(){this.src=''}
  }
  const media={matches:mobile,addEventListener(_,fn){this.change=fn},removeEventListener(){this.change=null}};
  vm.runInNewContext(src,{window,document,Audio,URL:{createObjectURL:()=>'/demo',revokeObjectURL(){}},fetch:async()=>({ok:true,blob:async()=>({})}),matchMedia:()=>media,AbortController,requestAnimationFrame:()=>1,cancelAnimationFrame(){}});
  const versions=[{key:'original-v1',label:'Original',recommended:true,fidelity:85},{key:'solo-v1',label:'Solo',fidelity:73}];
  const dispose=window.SongToSheetGuitarComparison.mount(root,{id:'x',instrument,reference_available:original,preview_limit:30,preview_duration:30,piano_versions:versions},{api:async()=>({versions,token:'ok'})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ready.length,2,root.querySelector('.guitar-comparison-status').textContent);
  ready.forEach(fn=>fn());
  const select=root.querySelector('.tb-variant');
  assert.equal(select.value,'original-v1');
  const toolbar=root.querySelector('.cmp-chosen'),tools=bar.querySelector('.score-tools');
  const picker=toolbar.querySelector('.tb-version-picker');
  const [first,second,compare]=picker.querySelector('.tb-version-list').children;
  assert.equal(first.getAttribute('aria-pressed'),'true');
  assert.equal(toolbar.querySelector('.cmp-dock-learn-btn').dataset.learn,'x');
  assert.equal(root.querySelector('.cmp-dock').querySelector('.cmp-dock-learn-btn'),null);
  function layout(small){
    for(const control of ['.sp-zoom','.tb-analysis']){
      assert.ok((small?tools:toolbar).querySelector(control));
      assert.equal((small?toolbar:tools).querySelector(control),null);
    }
    assert.equal(picker.hidden,!small);
    assert.equal(select.hidden,small);
    assert.equal(picker.open,false);
  }
  layout(mobile);
  if(mobile){
    const settings=root.querySelector('.cmp-dock-settings');
    settings.click();
    assert.equal(settings.getAttribute('aria-expanded'),'true');
    tools.querySelector('.cmp-sheet-close').click();
    assert.equal(settings.getAttribute('aria-expanded'),'false');
    settings.click();
    assert.ok(document.body.classList.contains('cmp-settings-open'));
  }
  if(original){
    assert.equal((mobile?root:bar).querySelector('.tb-sources').hidden,false);
    assert.equal(bar.querySelector('.tb-ref-graph').hidden,false);
  }else assert.equal(root.querySelector('.tb-sources'),null);
  const seek=mobile?root.querySelector('.tb-dock-seek'):bar.querySelector('input');
  seek.value=13;seek.oninput();
  await bar.querySelector('.score-play').click();
  assert.ok(players[0].playing());
  if(mobile){
    tools.querySelector('.cmp-sheet-close').click();
    picker.open=true;second.click();
    assert.equal(picker.open,false);
    assert.equal(select.value,'solo-v1');
    assert.equal(picker.querySelector('span').textContent,second.textContent);
    assert.equal(second.getAttribute('aria-pressed'),'true');
    assert.equal(first.getAttribute('aria-pressed'),'false');
    picker.open=true;second.click();
    assert.equal(picker.open,false);
  }else{select.value='solo-v1';select.onchange()}
  assert.equal(players[1].position(),13);assert.ok(players[1].playing());assert.ok(!players[0].playing());
  for(const size of [!mobile,mobile]){
    media.matches=size;media.change();layout(size);
    assert.ok(!document.body.classList.contains('cmp-settings-open'));
    assert.equal(players[1].position(),13);assert.ok(players[1].playing());
  }
  bar.querySelector('.tb-rewind').click();assert.equal(players[1].position(),8);
  assert.equal(root.querySelector('.tb-focus'),null);assert.ok(!root.classList.contains('is-picking'));
  if(mobile){picker.open=true;compare.click();assert.equal(picker.open,false)}
  else root.querySelector('.cmp-change').click();
  assert.ok(root.classList.contains('is-picking'));assert.ok(!root.classList.contains('tb-reading'));
  dispose();assert.equal(bar.childElementCount,0);
 });
}
