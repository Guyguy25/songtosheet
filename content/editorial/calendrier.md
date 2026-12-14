# Calendrier éditorial Tablurio

Cadence : 1 article par semaine (tâche planifiée du lundi). Ce fichier est la mémoire de l'agent : il le lit au début de chaque exécution et le met à jour à la fin.

## Infra blog
- Articles : `dev/articles.mjs` (tableau `ARTICLES`, versions `fr` + `en`), générés par `node dev/build-seo-pages.mjs`.
- Hubs : `/apprendre` (FR) et `/en/learn` (EN).
- Chaque nouvel article demande 2 réécritures dans `vercel.json` (FR + EN). Le sitemap et `routes.json` sont régénérés par le script.
- Détails complets : étape 0 du skill `tablurio-article-hebdo`.

## À faire (pistes à valider par la recherche de mots-clés)
Pistes de départ, pas encore vérifiées en volume. L'agent peut les réordonner ou les remplacer selon la Search Console et la SERP.
- Partition piano à partir d'une vidéo YouTube (annoncé « Bientôt » sur le hub depuis le 2026-12-14 ; vérifier la cannibalisation avec la page outil /partition-piano et /youtube-en-partition)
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
| 2026-12-14 | Relever un morceau à l’oreille (et comment l’IA le fait) | relever-un-morceau-a-l-oreille (EN : learn-songs-by-ear) | relever un morceau à l'oreille (EN : learn songs by ear) |

## Journal des exécutions
| Date | Sujet | PR | Remarques |
|---|---|---|---|
| 2026-11-30 | Mise en place de l'agent | (cette PR) | Kit skills + skill maître + voix + calendrier |
| 2026-11-30 | Partition ou tablature : laquelle choisir ? | voir GitHub | Article test, publié à la demande de Tanguy. Le générateur avait tb-analytics?v=1 (corrigé en v=2) ; ne pas committer assets/landing.css ni les pages dont seul le site-ui.css?v= change |
| 2026-12-07 | Morceaux faciles à la guitare pour débutant | voir GitHub | Pas de Search Console : 1er sujet « À faire ». Le générateur remet en français les aria-label des SVG sur les pages EN (et monte site-ui.css?v= / landing.css?v=) : changements annulés à la main, à corriger dans build-seo-pages.mjs. Forums forum-guitare.fr et Reddit non lisibles par l'agent |
| 2026-12-14 | Relever un morceau à l’oreille (et comment l’IA le fait) | voir GitHub | Pas de Search Console : 1er sujet « À faire ». Le générateur est désynchronisé des pages en ligne (prix 4,99 €/Lifetime, titres de cartes, H2 piano, tb-analytics v=2, site-ui v=7, landing v=7, aria-label FR sur pages EN) : seules les lignes liées à l'article (cartes « guides liés », hubs, JSON-LD hasPart) ont été appliquées aux pages existantes, le reste annulé. À corriger dans build-seo-pages.mjs. Aperçu visuel local refusé par le mode auto |
