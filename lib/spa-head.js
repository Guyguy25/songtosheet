'use strict';
/**
 * SEO des pages publiques servies par l'app (index.html) : /fonctionnalites, /resultats, /tarifs, /faq, /legal.
 *
 * Ces routes renvoient le même index.html que l'accueil (vercel.json → rewrites). Le navigateur corrige ensuite
 * le titre et la canonical en JavaScript, mais le HTML initial annonçait pour chacune : le titre de l'accueil,
 * la description de l'accueil, la canonical « / » et les hreflang de l'accueil. Google rendait la bonne version
 * (inspections Search Console), les robots qui lisent le HTML brut (Bing en partie, outils SEO, assistants IA) non,
 * et le HTML brut contredisait le rendu. dev/build-spa-pages.js écrit une copie de index.html par route avec ce <head>
 * (lancé à chaque déploiement, voir vercel.json → buildCommand).
 *
 * Rien de visible ne change : seules les balises du <head> sont réécrites.
 */
const SITE='https://tablurio.com';

// Titres identiques à ceux que le JavaScript de index.html applique déjà (const titles=…), pour que HTML brut et rendu concordent.
const ROUTES={
  '/fonctionnalites':{
    title:'Fonctionnalités — Tablurio.com',
    description:'Comment Tablurio transforme un lien YouTube, Spotify, Deezer ou un fichier audio en partition ou tablature : choix de l’instrument, lecture du relevé, exports PDF, MIDI et MusicXML.'
  },
  '/resultats':{
    title:'Résultats et exemples — Tablurio.com',
    description:'À quoi ressemble une partition générée par Tablurio : un exemple sur une mélodie originale, les formats disponibles et les limites à connaître sur les arrangements denses.'
  },
  '/tarifs':{
    title:'Tarifs et abonnements — Tablurio.com',
    description:'Tarifs Tablurio : 3 aperçus gratuits de 30 s, achat d’un seul morceau à 4,99 €, ou abonnement Starter et Pro sans engagement. Prix TTC en euros.'
  },
  '/faq':{
    title:'FAQ — Tablurio.com',
    description:'Questions fréquentes sur Tablurio : sources acceptées, instruments, précision de la transcription, formats d’export, aperçus gratuits, paiement et résiliation.'
  },
  '/legal':{
    title:'Informations légales — Tablurio.com',
    description:'Mentions légales, conditions d’utilisation et politique de confidentialité de Tablurio.'
  }
};

const escAttr=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
const escText=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');

/** Chemin normalisé (« /tarifs/ » → « /tarifs »). */
function routeOf(pathname){
  return String(pathname||'/').replace(/\/+$/,'')||'/';
}

/**
 * Réécrit le <head> de index.html pour une route publique. Renvoie null si la route n'est pas gérée
 * ou si une balise attendue manque (index.html a changé) : l'appelant sert alors le fichier tel quel.
 */
function rewriteHead(html,pathname){
  const meta=ROUTES[routeOf(pathname)];
  if(!meta||typeof html!=='string')return null;
  const url=SITE+routeOf(pathname);
  const head=html.indexOf('</head>');
  if(head<0)return null;
  let top=html.slice(0,head);
  const replace=(pattern,value)=>{
    if(!pattern.test(top))return false;
    top=top.replace(pattern,value);
    return true;
  };
  const ok=[
    replace(/<title>[^<]*<\/title>/,`<title>${escText(meta.title)}</title>`),
    replace(/<meta name="description" content="[^"]*"\s*\/?>/,`<meta name="description" content="${escAttr(meta.description)}" />`),
    replace(/<link rel="canonical" href="[^"]*"/,`<link rel="canonical" href="${url}"`)
  ].every(Boolean);
  if(!ok)return null;
  // Les hreflang de l'accueil (fr ↔ /en) ne concernent pas ces pages (le JavaScript les retire déjà au rendu).
  top=top.replace(/[ \t]*<link rel="alternate" hreflang="[^"]*" href="[^"]*" data-home-alt\s*\/?>\r?\n?/g,'');
  replace(/<meta property="og:url" content="[^"]*"\s*\/?>/,`<meta property="og:url" content="${url}" />`);
  replace(/<meta property="og:title" content="[^"]*"\s*\/?>/,`<meta property="og:title" content="${escAttr(meta.title)}" />`);
  replace(/<meta property="og:description" content="[^"]*"\s*\/?>/,`<meta property="og:description" content="${escAttr(meta.description)}" />`);
  replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/,`<meta name="twitter:title" content="${escAttr(meta.title)}" />`);
  replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/,`<meta name="twitter:description" content="${escAttr(meta.description)}" />`);
  return top+html.slice(head);
}

module.exports={ROUTES,rewriteHead,routeOf};
