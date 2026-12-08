# Calendrier éditorial Tablurio

Cadence : 1 article par semaine (tâche planifiée du lundi). Ce fichier est la mémoire de l'agent : il le lit au début de chaque exécution et le met à jour à la fin.

## Infra blog
- Articles : `dev/articles.mjs` (tableau `ARTICLES`, versions `fr` + `en`), générés par `node dev/build-seo-pages.mjs`.
- Hubs : `/apprendre` (FR) et `/en/learn` (EN).
- Chaque nouvel article demande 2 réécritures dans `vercel.json` (FR + EN). Le sitemap et `routes.json` sont régénérés par le script.
- Détails complets : étape 0 du skill `tablurio-article-hebdo`.

## À faire (pistes à valider par la recherche de mots-clés)
Pistes de départ, pas encore vérifiées en volume. L'agent peut les réordonner ou les remplacer selon la Search Console et la SERP.
- Relever un morceau à l'oreille, et comment l'IA le fait (annoncé « Bientôt » sur le hub)
- Partition piano à partir d'une vidéo YouTube
- Trouver la tablature d'une chanson introuvable sur les sites de tabs
- Apprendre une chanson à la guitare sans savoir lire la musique
- Transcrire une musique en partition : les méthodes possibles
- Alternative à Moises / Chordify (comparatif factuel)

## Publiés
| Date | Titre | Slug FR | Mot-clé principal |
|---|---|---|---|
| 2026-11-23 | Comment lire une tablature guitare | lire-une-tablature-guitare | lire une tablature guitare |
| 2026-11-24 | Transformer une chanson YouTube en tablature guitare | transformer-video-youtube-en-tablature | chanson youtube en tablature |
| 2026-11-25 | Alternative à Klangio : Tablurio vs Klangio | alternative-klangio | alternative klangio |
| 2026-11-25 | Alternative à Songsterr : Songsterr ou Tablurio ? | alternative-songsterr | alternative songsterr |
| 2026-11-30 | Partition ou tablature : laquelle choisir ? | partition-ou-tablature (EN : sheet-music-vs-tab) | partition ou tablature |
| 2026-12-07 | Morceaux faciles à la guitare pour débutant | morceaux-faciles-guitare-debutant (EN : easy-guitar-songs-for-beginners) | morceaux faciles guitare débutant |

## Journal des exécutions
| Date | Sujet | PR | Remarques |
|---|---|---|---|
| 2026-11-30 | Mise en place de l'agent | (cette PR) | Kit skills + skill maître + voix + calendrier |
| 2026-11-30 | Partition ou tablature : laquelle choisir ? | voir GitHub | Article test, publié à la demande de Tanguy. Le générateur avait tb-analytics?v=1 (corrigé en v=2) ; ne pas committer assets/landing.css ni les pages dont seul le site-ui.css?v= change |
| 2026-12-07 | Morceaux faciles à la guitare pour débutant | voir GitHub | Pas de Search Console : 1er sujet « À faire ». Le générateur remet en français les aria-label des SVG sur les pages EN (et monte site-ui.css?v= / landing.css?v=) : changements annulés à la main, à corriger dans build-seo-pages.mjs. Forums forum-guitare.fr et Reddit non lisibles par l'agent |
