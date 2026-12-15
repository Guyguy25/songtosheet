# Historique des actions SEO

Utilisé tant que le dépôt privé `Guyguy25/tablurio-seo-data` n'existe pas ; ensuite, l'historique continue dans `historique-seo.md` de ce dépôt (ce dépôt-ci est public : pas de chiffres Search Console détaillés ici).
Format : voir l'étape G du skill `tablurio-article-hebdo`.

## 2026-12-15 — Correction technique — /tarifs, /fonctionnalites, /resultats, /faq, /legal
- Intention : pages publiques de l'app (navigation, pas de mot-clé visé).
- Pourquoi : le HTML initial de ces routes était celui de l'accueil (titre, description, canonical « / », hreflang de l'accueil). Google rendait la bonne version, mais HTML brut et rendu se contredisaient.
- Modifications : `dev/build-spa-pages.js` + `lib/spa-head.js` écrivent une copie de index.html par route avec son propre `<head>` (titre, description, canonical, og, hreflang retirés). Aucun changement visible.
- Avant : canonical du HTML brut = « / » sur les 4 pages (constaté en production le 15/12).
- J14 (29/12) : vérifier dans Search Console (inspection d'URL) que la canonical déclarée et la canonical choisie par Google sont l'URL elle-même.

## 2026-12-15 — Correction technique — sitemap.xml
- Modifications : `lastmod` réel pour les articles (date de publication ou `updated`) au lieu du 21/11 partout.
- J14 : vérifier dans Search Console → Sitemaps que le fichier est lu sans erreur.

## 2026-12-15 — Enrichissement — /apprendre/alternative-songsterr, /en/learn/songsterr-alternative
- Mot-clé : alternative songsterr / songsterr alternative. Intention : comparaison d'outils.
- Pourquoi : la page affirmait en creux que Songsterr ne génère pas de tabs ; Songsterr propose une transcription IA (vérifié sur songsterr.com le 15/12).
- Modifications : comparatif réécrit, points forts de Songsterr reconnus, date de vérification affichée. Klangio : essai gratuit précisé (démos illimitées de 20 s sans compte).
- J28 (12/01/2027) : impressions et position sur « songsterr alternative ».

## 2026-12-15 — Optimisation — /en/youtube-to-sheet-music
- Mot-clé principal : youtube to sheet music ; secondaires : youtube to sheet music free, youtube video to sheet music, youtube to piano sheet music.
- Intention : transactionnelle.
- Score : 70/100 (ICP 20, intention 25, demande 15, position 15, valeur 0, produit 10, effort 5 → plafonné par l'absence de preuve originale, d'où un changement limité au titre et à la description).
- Pourquoi : « Free » dans le titre et « Free online converter » dans la description laissaient croire que la partition complète est gratuite.
- Modifications : titre « YouTube to Sheet Music (Free Preview): Any Video into Notes | Tablurio » ; description avec aperçus 30 s puis 4,99 € ou abonnement. Contenu inchangé.
- Avant : position moyenne ~13 (13 → 13,5 entre 1–5/12 et 8–12/12, audit OpenSEO du 14/12).
- J14 (29/12) : CTR et position de la page. J28 (12/01/2027). J60 (13/02/2027). Ne pas retoucher avant J28.
