'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {rewriteHead,ROUTES}=require('../lib/spa-head');

const INDEX=readFileSync(join(__dirname,'..','index.html'),'utf8');
const head=html=>html.slice(0,html.indexOf('</head>'));

test('chaque page publique de l’app a son titre, sa description et sa canonical dès le HTML initial',()=>{
  for(const route of Object.keys(ROUTES)){
    const html=rewriteHead(INDEX,route);
    assert.ok(html,`${route} : index.html doit contenir les balises attendues`);
    const h=head(html);
    assert.equal((h.match(/<title>/g)||[]).length,1);
    assert.ok(h.includes(`<title>${ROUTES[route].title}</title>`),route);
    assert.ok(h.includes(`<link rel="canonical" href="https://tablurio.com${route}"`),route);
    assert.ok(!/<link[^>]*hreflang/.test(h),'pas de hreflang de l’accueil');
    assert.ok(h.includes(`content="https://tablurio.com${route}"`),'og:url');
    assert.equal((h.match(/name="description"/g)||[]).length,1);
  }
});

test('le titre du HTML initial est celui que le JavaScript applique au rendu',()=>{
  for(const [route,meta] of Object.entries(ROUTES))
    assert.ok(INDEX.includes(`'${route}':'${meta.title}'`),`${route} : titre différent de index.html (const titles)`);
});

test('le corps de la page n’est pas modifié',()=>{
  const html=rewriteHead(INDEX,'/tarifs');
  assert.equal(html.slice(html.indexOf('</head>')),INDEX.slice(INDEX.indexOf('</head>')));
});

test('route non gérée ou HTML inattendu : rien n’est réécrit',()=>{
  assert.equal(rewriteHead(INDEX,'/'),null);
  assert.equal(rewriteHead(INDEX,'/app'),null);
  assert.equal(rewriteHead('<html><head></head><body></body></html>','/tarifs'),null);
  assert.ok(rewriteHead(INDEX,'/tarifs/'),'barre finale tolérée');
});

test('le middleware ne vise que ces routes',()=>{
  const src=readFileSync(join(__dirname,'..','middleware.js'),'utf8');
  const matcher=JSON.parse(src.match(/matcher:\s*(\[[^\]]*\])/)[1].replace(/'/g,'"'));
  assert.deepEqual(matcher.sort(),Object.keys(ROUTES).sort());
});
