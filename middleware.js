// Vercel Routing Middleware (projet sans framework) : uniquement pour les pages publiques servies par l'app.
// Donne à chacune son titre, sa description et sa canonical dès le HTML initial (voir lib/spa-head.js).
// En cas de souci (index.html injoignable, balise introuvable), la requête continue normalement : la page
// s'affiche exactement comme avant. Rien n'est appliqué aux autres routes.
import { next } from '@vercel/functions';
import spaHead from './lib/spa-head.js';

export const config = {
  matcher: ['/fonctionnalites', '/resultats', '/tarifs', '/faq', '/legal'],
};

export default async function middleware(request) {
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') return next();
    const url = new URL(request.url);
    const source = await fetch(new URL('/index.html', url), {
      // Les déploiements de prévisualisation protégés acceptent la même session que le visiteur.
      headers: { cookie: request.headers.get('cookie') || '', 'accept-encoding': 'identity' },
    });
    if (!source.ok) return next();
    const html = spaHead.rewriteHead(await source.text(), url.pathname);
    if (!html) return next();
    return new Response(request.method === 'HEAD' ? null : html, {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=0, must-revalidate',
        'x-tablurio-head': 'route',
      },
    });
  } catch {
    return next();
  }
}
