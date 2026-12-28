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

## 2026-12-28 — Maillage interne — /en/mp3-to-sheet-music et /mp3-en-partition (liens depuis 2 guides FR + 2 guides EN)
- Mot-clé principal (page cible) : audio to sheet music / mp3 to sheet music ; FR : mp3 en partition.
- Intention : transactionnelle (page cible) ; guides sources : « YouTube en tablature » et « partition ou tablature » (lecteurs qui veulent jouer un morceau précis).
- Score : 61/100 (détail : ICP 20, intention 15, demande 8, position 3, valeur 0, produit 10, effort 5). Intention 15 : le lien part d'un guide informationnel vers une page transactionnelle. Demande = volume externe estimé de la page cible (880/mois, audit OpenSEO du 14/12, non vérifié en live) ; Search Console inaccessible ; position non vérifiée = 3.
- Pourquoi cette action plutôt qu'une autre : seul candidat ≥ 60 sans critère bloquant. O2 (générateur de tabs) bloqué faute de capture réelle (aucune valeur originale possible) ; #5 Songscription (56) et #7 tab introuvable (41) sous le seuil sans données Search Console ; O1 (56) touche l'accueil. Constat vérifié dans le HTML généré : aucun guide EN ne liait la page MP3 ailleurs que dans le pied de page.
- Modifications : 1 phrase dans « Quelle méthode choisir ? » (FR/EN) du guide YouTube → tablature, et une parenthèse « ou importe son fichier audio » dans la dernière section de « Partition ou tablature » (FR/EN), avec lien vers la page MP3 de la langue. `updated: 2026-12-28` sur ces 2 articles (sitemap et dateModified). La page MP3 elle-même n'est pas modifiée (champ `tools` inchangé) pour ne pas fausser sa mesure J28 du 18/01/2027 ; les nouveaux liens entrants s'y ajoutent néanmoins : en tenir compte en lisant cette mesure.
- Avant : non relevé (Search Console inaccessible ce jour : dépôt privé non attaché à la tâche planifiée).
- J14 (11/01/2027) : (à remplir) · J28 (25/01/2027) : (à remplir) · J60 (26/02/2027) : (à remplir).
- Mesures arrivées à échéance ce jour : aucune (J14 des actions du 15/12 le 29/12 → à remplir le 04/01).
