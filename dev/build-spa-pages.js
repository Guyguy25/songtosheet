'use strict';
/**
 * Pages publiques de l'app (/tarifs, /fonctionnalites, /resultats, /faq, /legal) : une copie de index.html par route,
 * avec le <head> propre à la route (lib/spa-head.js). vercel.json réécrit chaque route vers sa copie.
 *
 * Lancé à chaque déploiement Vercel (vercel.json → buildCommand), donc toujours à jour avec index.html.
 * Les copies sont aussi commitées : si la commande de build ne tournait pas, les pages restent servies.
 * Aucune fonction serverless en plus (limite de 12 sur le plan Hobby).
 */
const {readFileSync,writeFileSync,mkdirSync}=require('fs');
const {join}=require('path');
const {ROUTES,rewriteHead}=require('../lib/spa-head');

const ROOT=join(__dirname,'..');
const OUT=join(ROOT,'outils','app');
const index=readFileSync(join(ROOT,'index.html'),'utf8');
mkdirSync(OUT,{recursive:true});
for(const route of Object.keys(ROUTES)){
  const html=rewriteHead(index,route);
  if(!html){console.error(`build-spa-pages : balises introuvables dans index.html pour ${route}`);process.exit(1);}
  writeFileSync(join(OUT,`${route.slice(1)}.html`),html);
}
console.log(`build-spa-pages : ${Object.keys(ROUTES).length} pages écrites dans outils/app/`);
