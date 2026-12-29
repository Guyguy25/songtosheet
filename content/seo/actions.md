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

## 2026-12-21 — Optimisation — /en/mp3-to-sheet-music
- Mot-clé principal : audio to sheet music ; secondaires : mp3 to sheet music, wav/m4a/flac to sheet music.
- Intention : transactionnelle (convertir un fichier audio maintenant).
- Score : 71/100 (détail : ICP 20, intention 25, demande 8, position 3, valeur 0, produit 10, effort 5). Demande = volume externe estimé (880/mois, audit OpenSEO du 14/12, non vérifié en live) faute de Search Console ; position non vérifiée = 3.
- Pourquoi cette action plutôt qu'une autre : à égalité avec O2 (71), l'optimisation passe avant l'enrichissement (ordre du skill) ; O2 exige une capture réelle que l'agent ne peut pas produire. Aucune autre page ne vise « audio to sheet music » (grep des sources) : pas de cannibalisation. Instantané Search Console inaccessible (dépôt privé non attaché à la tâche planifiée).
- Modifications : title « MP3 & Audio to Sheet Music Converter (WAV, M4A, FLAC) », meta description (audio, 25 Mo, 10 min, 3 aperçus gratuits de 30 s), H1 « Convert MP3 and audio to sheet music », intro élargie, 1 question FAQ (« audio qui n'est pas un MP3 »). Slug, nav et version FR inchangés (aucune demande FR mesurée). Faits vérifiés dans le code : 25 Mo (`lib/track-jobs.js`), 10 min (`lib/audio-limit.js`).
- Avant : non relevé (Search Console inaccessible ce jour) ; à reprendre depuis l'instantané du 21/12 dans `historique-seo.md`.
- J14 (04/01/2027) : (à remplir) · J28 (18/01/2027) : (à remplir) · J60 (19/02/2027) : (à remplir). Ne pas retoucher avant J28.
- Mesures arrivées à échéance ce jour : aucune (premières J14 le 29/12).

## 2026-12-29 — Création (remplacement + nouvelle page) — /apprendre/songsterr-vs-tablurio, /en/learn/songsterr-vs-tablurio (hors agent, demande de Tanguy)
- Mot-clé principal : songsterr vs tablurio / songsterr ou tablurio ; secondaires : alternative songsterr, songsterr IA, transcription songsterr.
- Intention : comparaison d'outils, commerciale (visiteurs qui connaissent déjà Songsterr et découvrent Tablurio sur TikTok / Instagram : ~90 % des commentaires citant un concurrent citent Songsterr, d'après Tanguy).
- Score indicatif : 61/100 (ICP 20, intention 15, demande 3 : aucune requête « songsterr » en Search Console sur la fenêtre du 12–25/12, signal social seulement ; position 3 ; valeur 5 : comparatif vérifié le jour même ; produit 10 ; effort 5). Action décidée par Tanguy, hors grille hebdo.
- Pourquoi une nouvelle URL plutôt qu'une seconde page : l'ancien comparatif visait déjà « Songsterr ou Tablurio ». Deux pages auraient cannibalisé ; l'ancien contenu était en partie faux (Songsterr transcrit aussi piano, voix et partitions, app en français, export MusicXML). Fusion : nouvelle URL alignée sur la requête, redirections 301 depuis `/apprendre/alternative-songsterr` et `/en/learn/songsterr-alternative` (2 impressions sur 14 jours, rien à perdre).
- Modifications : nouvel article FR/EN (tableau daté du 29/12/2026, points forts de Songsterr, vrais avantages de Tablurio : liens Spotify/Deezer, achat d'un seul morceau, plusieurs versions comparées, mode Apprendre) ; ancienne entrée retirée de `dev/articles.mjs` ; `EN_LINKS` mis à jour ; redirections dans `vercel.json`.
- Avant : `/apprendre/alternative-songsterr` 2 impressions, position 7, 0 clic (12–25/12).
- J14 (12/01/2027) : (à remplir) · J28 (26/01/2027) : (à remplir) · J60 (27/02/2027) : (à remplir). Vérifier aussi dans l'admin (Tunnel → Pages SEO) si la page amène des générations et des paiements.

## 2026-12-29 — Création — /apprendre/tablature-introuvable, /en/learn/make-tabs-for-any-song (hors agent, demande de Tanguy)
- Mot-clé principal : tablature introuvable / créer une tablature d'une chanson ; EN : how to make guitar tabs for a song, tabs for a song not online ; secondaires : faire la tab d'une chanson, logiciel gratuit tablature.
- Intention : informationnelle à forte intention produit (la tab n'existe pas → il faut la créer), alimente `/tablature-guitare` et `/en/guitar-tab-generator`.
- Score indicatif : 51/100 (ICP 20, intention 5, demande 0 : inconnue, position 3, valeur 5 : exemple original « générer puis corriger », produit 10, effort 3 → plafonné par l'absence de demande mesurée). L'agent l'avait noté 41 le 28/12 ; publié à la demande de Tanguy (questions répétées en commentaires).
- Déduplication : distinct de `transformer-video-youtube-en-tablature` (source YouTube uniquement, 3 méthodes) et de `relever-un-morceau-a-l-oreille` (méthode à l'oreille) : cette page part de la recherche infructueuse, couvre toutes les sources (Spotify, Deezer, fichier, propre enregistrement) et la correction d'une tab générée ; elle renvoie vers les deux guides au lieu de les répéter. Backlog #7, #11, #14 couverts.
- Modifications : nouvel article FR/EN ; liens entrants : bloc « guides » de `/tablature-guitare` et `/en/guitar-tab-generator`, hubs, comparatif Songsterr. Page MP3 volontairement non liée (J28 le 18/01/2027).
- Avant : page inexistante.
- J14 (12/01/2027) : (à remplir) · J28 (26/01/2027) : (à remplir) · J60 (27/02/2027) : (à remplir).

