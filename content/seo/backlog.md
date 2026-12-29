# Backlog SEO Tablurio (priorisé, dédupliqué)

Mis à jour le 2026-12-21 (agent hebdo) ; créé le 2026-12-15 à partir de l'audit OpenSEO (14/12), des pages existantes et de la Search Console.
Ce n'est **pas** une autorisation de créer ces pages : chaque lundi, l'agent score 3 à 5 candidats (`scoring.md`) et n'en traite qu'un.
Statuts : `à scorer`, `prêt` (scoré ≥ 60), `en cours`, `fait AAAA-MM-JJ`, `bloqué (raison)`, `fusionné → X`.

## 1. Optimisations de pages existantes (à faire avant toute création)

| # | Action | Page | Pourquoi | Statut |
|---|---|---|---|---|
| O1 | Différencier l'accueil EN et le générateur de tabs | `/en` vs `/en/guitar-tab-generator` | Les deux apparaissent sur « ai tab generator » / « tab generator ». L'accueil vise « AI Sheet Music & Guitar Tab Generator » : le recentrer sur la marque + « sheet music & tabs from any song », et laisser « guitar tab generator » à la page dédiée (ancres internes comprises). | à scorer après la core update (56/100 le 21/12 : touche l'accueil, effort/risque 0) |
| O2 | Renforcer `/en/guitar-tab-generator` | `/en/guitar-tab-generator` | « guitar tab generator » 3 600/mois (KD 3, non vérifié en live), « ai guitar tab generator » 390, « audio to guitar tab » 110. Ajouter : exemple réel (capture riff + tab générée), sources acceptées dont MP3, limites réelles, différence génération / tab écrite à la main, CTA de génération directe. | prêt sous réserve (71/100 le 21/12) : attend 2–3 captures réelles de Tanguy (riff → tab) ; sans capture, valeur originale 0 |
| O3 | Preuves sur `/en/youtube-to-sheet-music` | `/en/youtube-to-sheet-music` | Meilleure page commerciale (position ~13 stable). Titre et description rendus honnêtes le 15/12 (« Free Preview »). Prochaine étape : un exemple avant/après réel (guitare et piano), sans réécrire la page. Attendre J28 (12/01/2027) avant de retoucher. | en cours (titre fait 2026-12-15) |
| O4 | « Audio to sheet music » sur la page MP3 | `/en/mp3-to-sheet-music` | « audio to sheet music » 880/mois (KD 26). La page parle de MP3/WAV/M4A : élargir titre et intro à « audio » sans créer de nouvelle page. | fait 2026-12-21 (title, meta, H1, intro, 1 FAQ ; J28 le 18/01/2027) |
| O5 | Lien vers la page MP3 dans le bloc « Every way to get your notes » des guides EN | guides `/en/learn/*` | Le bloc d'outils des guides ne liste pas `/en/mp3-to-sheet-music`. | prêt (63/100 le 21/12) |
| O6 | Comparatif Songsterr à jour | `/apprendre/songsterr-vs-tablurio`, `/en/learn/songsterr-vs-tablurio` | Songsterr AI (YouTube/audio, piano, voix, partitions, Plus 9,99 $, 50 transcriptions) ; app en français. Ancienne URL `alternative-songsterr` redirigée en 301. | fait 2026-12-15, refait 2026-12-29 (nouvelle URL ; J28 le 26/01/2027) |

## 2. Nouvelles pages candidates (dédupliquées)

| # | Sujet | URL envisagée | Verdict de déduplication | Statut |
|---|---|---|---|---|
| 1 | MP3 to Guitar Tabs | `/en/mp3-to-guitar-tabs` | Intention distincte de `/en/mp3-to-sheet-music` (tab vs partition) et plus précise que le générateur. « mp3 to tabs » 210/mois, KD 0 ; Songscription n°1, Klangio n°2. Candidat sérieux après O2 (sinon cannibalisation avec le générateur). | à scorer après O2 |
| 2 | YouTube to Guitar Tabs (page outil) | `/en/youtube-to-guitar-tabs` | Le guide `/en/learn/youtube-to-guitar-tabs` existe. « youtube to tabs » ressort déjà sur `/en/youtube-to-sheet-music` (pos. ~9). D'abord optimiser le guide (CTA vers l'outil, exemple réel) ; page outil seulement si la Search Console montre une intention transactionnelle que le guide ne capte pas. | fusionné → optimiser le guide |
| 3 | MP3 en tablature | `/mp3-en-tablature` | FR : aucune demande mesurée. Attendre que #1 prouve l'intérêt en EN. | à scorer plus tard |
| 4 | YouTube en tablature | `/youtube-en-tablature` | Le guide FR `transformer-video-youtube-en-tablature` et `/tablature-guitare` couvrent l'intention. | fusionné → guide FR |
| 5 | Songscription Alternative | `/en/learn/songscription-alternative` | Songscription est n°1 sur nos requêtes principales : ceux qui le comparent sont l'ICP. Vérifier ses offres le jour même (les sources tierces se contredisent sur ses prix). | à scorer |
| 6 | Ultimate Guitar Alternative | `/en/learn/ultimate-guitar-alternative` | 50/mois, KD 12. Intention « bibliothèque » : angle « quand la tab n'est pas sur UG ». Proche de #7. | à scorer seulement si la Search Console montre des requêtes « ultimate guitar » distinctes de #7 (sinon cannibalisation avec `/en/learn/make-tabs-for-any-song`) |
| 7 | Trouver une tab introuvable / How to Find Tabs for Any Song | `/apprendre/tablature-introuvable` + `/en/learn/make-tabs-for-any-song` | #7, #11 (section « ton propre enregistrement ») et #14 couverts. Publié à la demande de Tanguy (commentaires TikTok/Instagram) malgré un score agent de 41 le 28/12. | fait 2026-12-29 (J28 le 26/01/2027) |
| 8 | Spotify to Guitar Tabs | `/en/spotify-to-guitar-tabs` | `/en/spotify-to-sheet-music` existe ; demande inconnue. | à scorer plus tard |
| 9 | Guitar Riff to Tab | `/en/learn/guitar-riff-to-tab` | Proche de #15. Fusion possible « riff ou solo ». | à scorer |
| 10 | Vocal to Sheet Music | `/en/vocal-to-sheet-music` | 20/mois. Faible demande. | à scorer plus tard |
| 11 | Transcribe a Live Recording | `/en/learn/transcribe-live-recording` | Très ICP, demande inconnue. Peut devenir une section de #7. | fusionné → #7 (section fichier audio / propre enregistrement) |
| 12 | Alternative à Songscription (FR) | `/apprendre/alternative-songscription` | Version FR de #5, faite en même temps si #5 est retenu. | fusionné → #5 |
| 13 | Alternative à Ultimate Guitar (FR) | `/apprendre/alternative-ultimate-guitar` | Version FR de #6. | fusionné → #6 |
| 14 | Trouver une tablature introuvable | — | voir #7 | fusionné → #7 |
| 15 | How to Transcribe a Guitar Solo | `/en/learn/transcribe-guitar-solo` | voir #9 | à scorer |
| 16 | How to Transcribe Piano Music | `/en/learn/transcribe-piano-music` | Informationnel ; alimente `/en/piano-sheet-music`. | à scorer plus tard |
| 17 | Import MusicXML into MuseScore | `/en/learn/import-musicxml-musescore` | Contenu d'aide (après achat), faible intention commerciale. Mieux : section de `/en/musicxml`. | fusionné → `/en/musicxml` |
| 18 | Sheet Music from a Recording | `/en/learn/sheet-music-from-recording` | Cannibalise `/en/mp3-to-sheet-music` (+ O4). | fusionné → O4 |
| 19 | Bass Tab Generator | `/en/bass-tab-generator` | 590/mois, KD 0, mais la basse est en bêta. | bloqué (fonctionnalité en bêta) |
| 20 | How to Slow Down a Song to Learn Guitar | `/en/learn/slow-down-song-guitar` | Informationnel, faible lien avec l'achat. | à scorer plus tard |

## 3. Mots-clés écartés pour l'instant

- « audio to midi » (5 400/mois) et « youtube to midi » (720) : besoin surtout de production musicale (DAW), hors ICP. À reconsidérer seulement si la page `/en/midi` reçoit des visiteurs qui génèrent puis paient.
