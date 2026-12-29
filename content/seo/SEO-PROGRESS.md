# SEO Tablurio — suivi du chantier

Fichier de reprise : permet de continuer sans refaire l'analyse. Dernière mise à jour : 2026-12-21 (agent hebdo, branche `seo/2026-12-21-audio-to-sheet-music`).
Objectif : des clients payants venus du SEO. Pas de pages, d'impressions ou de trafic qui ne convertit pas.

## Prochaine action
1. ✅ PR #140 mergée et vérifiée en production le 15/12.
2. ✅ Instantané Search Console gratuit en service depuis le 15/12 (dépôt privé `Guyguy25/tablurio-seo-data`, chaque lundi 5 h 40, accès OAuth lecture seule : voir `README-gsc.md`).
3. ✅ Agent du 21/12 : O4 fait (« audio to sheet music » sur `/en/mp3-to-sheet-music`, 71/100). Search Console non lue : le dépôt privé `tablurio-seo-data` n'est pas attaché à la tâche planifiée (à corriger par Tanguy).
4. Agent du 28/12 : candidats : O5 (maillage vers la page MP3, 63), O2 si les captures sont fournies (71), #7 trouver une tab introuvable. Ne pas retoucher `/en/mp3-to-sheet-music` avant le 18/01/2027. Les J14 des actions du 15/12 (échéance 29/12) se remplissent à l’exécution du 04/01.
5. ✅ 29/12 (hors agent, demande de Tanguy) : `/apprendre/songsterr-vs-tablurio` + `/en/learn/songsterr-vs-tablurio` (remplace `alternative-songsterr` / `songsterr-alternative`, redirigées en 301) et `/apprendre/tablature-introuvable` + `/en/learn/make-tabs-for-any-song` (backlog #7). Ne pas retoucher ces 4 pages avant le 26/01/2027 (J28), sauf erreur factuelle. Liste des intentions couvertes : `content/editorial/calendrier.md`.
6. ⚠️ `main` a 10 tests en échec qui ne viennent pas du SEO (8 × `result-controls`, `score-meter`, copies `outils/app/*.html` non régénérées) : c'est ce qui bloque le merge automatique de la PR #149 (agent du 28/12).

## Diagnostic de la baisse du 8 décembre
- **Aucune régression technique introduite entre le 5 et le 9 décembre.** Les seuls commits sur les pages SEO dans cette période (8/12 : prix 4,99 €, retrait du Lifetime, traduction du paiement) ont modifié le JSON-LD et des textes d'offres, pas les titres, canonicals, robots ou hreflang.
- **Mise à jour antispam Google confirmée** : « December 2026 spam update », publiée sur le Search Status Dashboard, du 8/12 au 9/12. La coïncidence de dates est réelle ; la causalité n'est pas démontrée (aucune pénalité manuelle signalée, pages toujours indexées).
- **Une mise à jour principale (core) de décembre a été pré-annoncée par Google et n'est pas encore sortie** au 15/12 : nouvelle volatilité à attendre. Ne pas tirer de conclusion ni lancer de refonte avant qu'elle soit terminée plus 2 semaines.
- La baisse touche surtout l'accueil anglais `/en` et les requêtes génériques en position 30–70 (« tablature », « ai tab generator »), où un domaine de 4 semaines avec ~10 domaines référents est fragile. La page commerciale `/en/youtube-to-sheet-music` garde sa position (~13).
- Le rythme d'une publication par semaine n'est pas en cause (rien ne l'indique).

## Problèmes confirmés et corrigés (branche `seo/audit-dec-2026`)
| Problème | Constat | Correction |
|---|---|---|
| HTML initial identique pour `/`, `/tarifs`, `/fonctionnalites`, `/resultats`, `/faq` | Vérifié en production : ces routes servent `index.html` (rewrites Vercel). Titre, description, canonical « / » et hreflang de l'accueil dans le HTML brut. Le JavaScript corrigeait titre et canonical au rendu (d'où les canonicals correctes dans Search Console), **pas** la meta description ni og:url. | `dev/build-spa-pages.js` + `lib/spa-head.js` : une copie de `index.html` par route (`outils/app/*.html`) avec titre, description, canonical, og:*, twitter:* propres, hreflang de l'accueil retirés. Régénérée à chaque déploiement (`vercel.json` → `buildCommand`, `outputDirectory: "."`) et commitée en secours. Un middleware a d'abord été essayé : refusé par Vercel (13ᵉ fonction, limite Hobby de 12). Tests : `tests/spa-head.test.js` (dont copies à jour avec index.html). |
| `lastmod` du sitemap figé au 21/11 pour toutes les URL | `TODAY` constant dans le générateur. | Date réelle des articles (`date` ou `updated`) ; `dateModified` du JSON-LD idem. |
| Générateur désynchronisé des pages en ligne | Une régénération réintroduisait le Lifetime 99 € (retiré le 8/12), d'anciennes cartes d'offres, un H2 piano, `tb-analytics?v=2` et des aria-label français sur les pages anglaises. Risque à chaque article hebdo. | Sources `dev/*.mjs` alignées sur les pages en ligne ; aria-label anglais sur les pages EN ; versions d'assets alignées. Une régénération ne change plus que `site-ui.css?v=` (cache uniquement). |
| Comparatif Songsterr obsolète | Songsterr propose une transcription IA (lien YouTube ou fichier audio ; Plus 9,99 $/mois, 50 transcriptions complètes/mois, export MIDI et Guitar Pro), vérifié sur songsterr.com le 15/12. | Article FR/EN réécrit, points forts de Songsterr reconnus, date de vérification. |
| Klangio : essai gratuit imprécis | Démos de 20 s illimitées et sans compte (klang.io). | Tableau et FAQ précisés. |
| « Free » trompeur sur `/en/youtube-to-sheet-music` | Description « Free online … converter » alors que seuls les aperçus de 30 s sont gratuits. | Titre « (Free Preview) » et description avec 4,99 € / abonnement. Contenu inchangé. |
| Attribution SEO incomplète | Source et page d'arrivée de la 1ʳᵉ visite déjà suivies (MongoDB `analytics_visitors`), mais pas de vue « page SEO → génération réussie → vente ». | Dernière source non directe (`last_touch`), tableau admin « Pages SEO » (onglet Tunnel) : visiteurs, générations, générations réussies, comptes, paywall, paiements, abonnés, revenu à l'unité, par page d'arrivée exacte ; « assistés » (1ʳᵉ visite ailleurs, retour par Google). |

## Problèmes écartés (non confirmés ou sans impact)
- **18 H1 sur les pages de l'app** : vues masquées d'une application monopage. Google ne pénalise pas plusieurs H1 ; les retirer changerait le rendu. Non modifié.
- **Contenu des mentions légales extrait** : vue `/legal` masquée dans le même HTML. Sans effet notable une fois chaque route correctement identifiée.
- **33 titres / 17 meta « trop longs »** : repères d'outils, pas des règles Google. Changés seulement quand le texte était trompeur (YouTube « Free »).
- **Pages en noindex** (`/admin`, `/app`, `/connexion`, `/upgrade`, `/comparatif.html`, `/statistiques.html`…) : voulues. Données admin protégées côté serveur (rôle admin vérifié sur chaque route API), pas seulement par noindex.
- **Pages statiques** (outils, guides, hubs, infos) : 1 H1, canonical auto-référente, hreflang FR↔EN réciproques, présentes dans le sitemap. RAS.
- **robots.txt** : bloque seulement `/api/`. RAS.
- **Ancien domaine** : `songtosheet.vercel.app` redirige en 301 vers tablurio.com (vercel.json). RAS.
- **`/en/learn/learn-songs-by-ear` inconnue de Google** : publiée le 14/12, normal.

## Points ouverts (non traités cette fois)
- **IndexNow** (`.github/workflows/indexnow.yml`) soumet toutes les URL du sitemap à chaque push touchant `index.html` ou `outils/`, soit plusieurs fois par jour. Bing recommande de ne soumettre que les URL modifiées. À restreindre aux URL changées (faible priorité, sans impact Google).
- **Core Web Vitals** : non mesurés ici (pas d'accès réseau au site depuis l'agent). À lire dans Search Console → Signaux Web essentiels, ou PageSpeed Insights sur `/en/youtube-to-sheet-music` et `/en/guitar-tab-generator`. `index.html` fait 366 Ko.
- **Concurrents non encore vérifiés** (Ultimate Guitar, Songscription, La Touche Musicale, Melody Scanner, Note2Tabs, Audio2Guitar, Tabtify) : aucun contenu existant ne les cite ; vérification à faire le jour où une page les compare (règle du skill). Les sources tierces sur les prix de Songscription se contredisent : vérifier sur songscription.ai.

## Tests réalisés
- `node --test tests/*.test.js` : 195 tests, 0 échec (dont nouveaux : `spa-head`, attribution `last_touch`, pages SEO du tunnel).
- `node dev/build-seo-pages.mjs` : génération sans erreur ; diff limité aux changements voulus.
- HTML de production de `/tarifs` récupéré le 15/12 : identique à `index.html` (problème confirmé avant correction).
- Script Search Console testé hors ligne sur des données synthétiques (fenêtres, cache, résumé).
- Aperçu Vercel de la PR (déploiement READY, 15/12) : `/tarifs` sert le bon titre, la bonne description et la canonical `/tarifs` ; `/api/health` répond `ok` (fonctions intactes) ; assets et pages de guides servis ; `node_modules` non exposé ; le build lance bien `build-spa-pages` (5 pages).
- **À faire par Tanguy avant merge** : ouvrir `/tarifs` sur l'aperçu, vérifier visuellement la page et l'ouverture du paiement. Seul changement d'infrastructure : la commande de build ajoutée dans `vercel.json`.

## Mesurer les ventes issues du SEO
- Admin → Tunnel → « Pages SEO : ce qui génère et ce qui vend ». Lecture : une page qui amène des générations réussies mais aucun paywall vu = problème de parcours ; beaucoup de visiteurs sans génération = intention mal servie.
- Revenu : achats à l'unité réellement payés (MongoDB `song_purchases`). Les abonnements sont comptés en nombre (le montant exact encaissé par Whop n'est pas recalculé, pour éviter un double comptage ou un montant inventé).
- Limites assumées : Google ne transmet pas la requête tapée, donc pas d'attribution requête → acheteur. Navigateurs qui bloquent le stockage local : visite non reliée (comptée comme « inconnue »). Le suivi n'utilise ni cookie ni IP (aucun bandeau de consentement ajouté) ; si un outil tiers de suivi est ajouté un jour, le consentement deviendra nécessaire.

## Feuille de route 90 jours
**J0–J7 (15–22/12)** : merger cette PR après vérification ; mettre en place l'instantané Search Console ; laisser passer la core update de décembre ; relever les KPI de référence (Search Console + onglet Pages SEO).
**J8–J30 (→ 14/01)** : O2 générateur de tabs EN (exemples réels, MP3, limites) ; O1 accueil EN vs générateur ; O4 « audio to sheet music » ; preuves avant/après sur YouTube to Sheet Music (après J28 du 12/01) ; premiers backlinks.
**J31–J60 (→ 13/02)** : tester MP3 to Guitar Tabs si O2 progresse ; page « trouver une tab introuvable » (FR/EN) ; versions FR seulement là où la demande FR existe ; identifier les pages qui produisent des générations réussies.
**J61–J90 (→ 15/03)** : accélérer sur les familles qui vendent ; réévaluer la cadence ; envisager le programmatique seulement avec droits, qualité et preuve commerciale.

## Backlinks (gratuit, progressif, sans spam)
Principe : un lien se mérite par une démonstration utile. Pas d'achat, pas de messages automatisés, pas de commentaires de forum en série.
1. **Annuaires d'outils réellement pertinents** (1 h, une fois) : There's An AI For That, Futurepedia, Toolify, AlternativeTo (fiches « alternative à Songsterr / Klangio »), Product Hunt (lancement préparé avec la vidéo YouTube existante), BetaList. Vérifier pour chacun que l'inscription est gratuite.
2. **Professeurs de guitare et de piano** (5 contacts par semaine, écrits à la main) : leur proposer un accès Pro gratuit pour leurs élèves en échange d'un retour ; un lien vient naturellement s'ils l'utilisent dans leurs ressources.
3. **Créateurs YouTube de covers / tutos** : leur générer la tab de leur propre reprise (dont ils ont les droits) et la leur offrir ; lien en description si ça leur sert.
4. **Blogs guitare / piano** (FR et EN) : proposer un article invité concret (« comment relever un solo en 20 minutes : à l'oreille vs IA », avec captures réelles), pas un texte promotionnel.
5. **Communautés** (Reddit r/guitarlessons, r/piano, forums) : répondre seulement aux questions où Tablurio résout le problème, en le présentant comme le fondateur. Jamais en série.
6. **Ressources pédagogiques** : écoles de musique, MJC, conservatoires (FR) : page ressources « outils numériques ».
Suivi : noter chaque lien obtenu (date, domaine, page) dans l'historique.

## Ce qui nécessite Tanguy
1. Ouvrir `/tarifs` sur l'aperçu Vercel de la PR (affichage + paiement), puis merger.
2. ✅ Fait (Search Console branchée le 15/12).
3. Après le merge : Search Console → Inspection d'URL sur `https://tablurio.com/tarifs` → « Tester l'URL en direct » ; vérifier la canonical.
4. Fournir 2–3 captures réelles (riff → tab, morceau YouTube → partition piano) pour les pages O2 et O3.
5. Une fois par mois : recopier le tableau « Pages SEO » de l'admin dans l'historique (l'agent n'a pas accès à l'admin).
