# Calendrier éditorial Tablurio

Cadence (depuis le 15/12/2026) : une action SEO par semaine (tâche planifiée du lundi) : optimisation, enrichissement, maillage, correction ou nouvelle page, au choix selon le score (`content/seo/scoring.md`). Au plus une nouvelle page par semaine, et aucune si une optimisation a plus de potentiel. Ce fichier liste les articles ; le suivi global est dans `content/seo/SEO-PROGRESS.md`.

## Infra blog
- Articles : `dev/articles.mjs` (tableau `ARTICLES`, versions `fr` + `en`), générés par `node dev/build-seo-pages.mjs`.
- Hubs : `/apprendre` (FR) et `/en/learn` (EN).
- Chaque nouvel article demande 2 réécritures dans `vercel.json` (FR + EN). Le sitemap et `routes.json` sont régénérés par le script.
- Détails complets : étape 0 du skill `tablurio-article-hebdo`.

## À faire (pistes à valider par la recherche de mots-clés)
Pistes de départ, pas encore vérifiées en volume. L'agent peut les réordonner ou les remplacer selon la Search Console et la SERP.
- Partition piano à partir d'une vidéo YouTube (annoncé « Bientôt » sur le hub depuis le 2026-12-14 ; vérifier la cannibalisation avec la page outil /partition-piano et /youtube-en-partition)
- Apprendre une chanson à la guitare sans savoir lire la musique
- Transcrire une musique en partition : les méthodes possibles
- Alternative à Moises / Chordify (comparatif factuel)

## Publiés
| Date | Titre | Slug FR | Mot-clé principal |
|---|---|---|---|
| 2026-11-23 | Comment lire une tablature guitare | lire-une-tablature-guitare | lire une tablature guitare |
| 2026-11-24 | Transformer une chanson YouTube en tablature guitare | transformer-video-youtube-en-tablature | chanson youtube en tablature |
| 2026-11-25 | Alternative à Klangio : Tablurio vs Klangio | alternative-klangio | alternative klangio |
| 2026-11-25 | ~~Alternative à Songsterr : Songsterr ou Tablurio ?~~ remplacé le 2026-12-29 (redirection 301 vers songsterr-vs-tablurio) | alternative-songsterr (EN : songsterr-alternative) | alternative songsterr |
| 2026-11-30 | Partition ou tablature : laquelle choisir ? | partition-ou-tablature (EN : sheet-music-vs-tab) | partition ou tablature |
| 2026-12-07 | Morceaux faciles à la guitare pour débutant | morceaux-faciles-guitare-debutant (EN : easy-guitar-songs-for-beginners) | morceaux faciles guitare débutant |
| 2026-12-14 | Relever un morceau à l’oreille (et comment l’IA le fait) | relever-un-morceau-a-l-oreille (EN : learn-songs-by-ear) | relever un morceau à l'oreille (EN : learn songs by ear) |

| 2026-12-29 | Songsterr vs Tablurio : lequel choisir pour ton morceau ? | songsterr-vs-tablurio (EN : songsterr-vs-tablurio) | songsterr vs tablurio, songsterr ou tablurio (secondaires : alternative songsterr, songsterr IA) |
| 2026-12-29 | Tablature introuvable : comment créer la tab d’une chanson | tablature-introuvable (EN : make-tabs-for-any-song) | tablature introuvable, créer une tablature d’une chanson (EN : how to make guitar tabs for a song, tabs not online) |

## Intentions déjà couvertes (anti-cannibalisation : à vérifier avant toute nouvelle page)
Une nouvelle page ne doit viser aucune de ces intentions. Pour les renforcer : enrichir la page existante (après sa J28), pas en créer une autre.
| Intention | Page FR | Page EN | Ne pas créer |
|---|---|---|---|
| Comparer Songsterr et Tablurio / chercher une alternative à Songsterr (y compris sa transcription IA) | `/apprendre/songsterr-vs-tablurio` | `/en/learn/songsterr-vs-tablurio` | « songsterr alternative », « songsterr AI vs », « songsterr gratuit » en page séparée |
| Comparer Klangio et Tablurio | `/apprendre/alternative-klangio` | `/en/learn/klangio-alternative` | — |
| La tab d’une chanson n’existe pas : la trouver ou la créer (oreille, IA, générer puis corriger) | `/apprendre/tablature-introuvable` | `/en/learn/make-tabs-for-any-song` | « trouver une tablature introuvable », « find tabs for any song », « make your own guitar tab », « tab not on Ultimate Guitar » (backlog #6 : seulement si la Search Console montre une intention UG distincte) |
| Transformer une vidéo YouTube en tablature (3 méthodes) | `/apprendre/transformer-video-youtube-en-tablature` | `/en/learn/youtube-to-guitar-tabs` | page outil « YouTube en tablature » (backlog #2/#4) |
| Relever un morceau à l’oreille | `/apprendre/relever-un-morceau-a-l-oreille` | `/en/learn/learn-songs-by-ear` | « transcrire un solo » sans angle distinct |
| Lire une tablature | `/apprendre/lire-une-tablature-guitare` | `/en/learn/how-to-read-guitar-tabs` | — |
| Partition ou tablature | `/apprendre/partition-ou-tablature` | `/en/learn/sheet-music-vs-tab` | — |
| Morceaux faciles guitare débutant | `/apprendre/morceaux-faciles-guitare-debutant` | `/en/learn/easy-guitar-songs-for-beginners` | — |

## Journal des exécutions
| Date | Sujet | PR | Remarques |
|---|---|---|---|
| 2026-11-30 | Mise en place de l'agent | (cette PR) | Kit skills + skill maître + voix + calendrier |
| 2026-11-30 | Partition ou tablature : laquelle choisir ? | voir GitHub | Article test, publié à la demande de Tanguy. Le générateur avait tb-analytics?v=1 (corrigé en v=2) ; ne pas committer assets/landing.css ni les pages dont seul le site-ui.css?v= change |
| 2026-12-07 | Morceaux faciles à la guitare pour débutant | voir GitHub | Pas de Search Console : 1er sujet « À faire ». Le générateur remet en français les aria-label des SVG sur les pages EN (et monte site-ui.css?v= / landing.css?v=) : changements annulés à la main, à corriger dans build-seo-pages.mjs. Forums forum-guitare.fr et Reddit non lisibles par l'agent |
| 2026-12-14 | Relever un morceau à l’oreille (et comment l’IA le fait) | voir GitHub | Pas de Search Console : 1er sujet « À faire ». Le générateur est désynchronisé des pages en ligne (prix 4,99 €/Lifetime, titres de cartes, H2 piano, tb-analytics v=2, site-ui v=7, landing v=7, aria-label FR sur pages EN) : seules les lignes liées à l'article (cartes « guides liés », hubs, JSON-LD hasPart) ont été appliquées aux pages existantes, le reste annulé. À corriger dans build-seo-pages.mjs. Aperçu visuel local refusé par le mode auto |
| 2026-12-15 | Audit SEO (hors agent) | seo/audit-dec-2026 | Générateur resynchronisé avec les pages en ligne (Lifetime, cartes, aria-label EN, versions) : une régénération ne change plus que ce qui est voulu. Comparatifs Songsterr/Klangio vérifiés et corrigés. Skill refondu (action hebdo scorée). |
| 2026-12-21 | Optimisation /en/mp3-to-sheet-music (« audio to sheet music ») | seo/2026-12-21-audio-to-sheet-music | Pas d'article cette semaine (action scorée). Search Console inaccessible (dépôt privé non attaché à la tâche). Tableau de bord Google non lisible par l'agent |
| 2026-12-29 | Songsterr vs Tablurio + Tablature introuvable (hors agent, demande de Tanguy) | seo/2026-12-29-songsterr-vs-tablurio-tablature-introuvable | Action ponctuelle hors automatisation. Ancien comparatif Songsterr remplacé (infos périmées : Songsterr transcrit désormais piano, voix, partitions ; app en français ; export MusicXML) et redirigé en 301. /en (accueil EN) volontairement non régénéré : son bloc guides pointe encore vers l’ancienne URL (redirigée) et sera mis à jour à la prochaine régénération, sans autre changement. Tests : 10 échecs déjà présents sur main, aucun nouveau |
