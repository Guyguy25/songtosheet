---
name: tablurio-article-hebdo
description: Action SEO hebdomadaire de tablurio.com (lundi) : lit les données Search Console et de conversion, choisit l'action au meilleur potentiel commercial (corriger, optimiser, enrichir, mailler, créer une page, ou ne rien publier), l'exécute, la contrôle, l'historise et ouvre la Pull Request. Utiliser pour l'article de la semaine, l'action SEO hebdo ou pour exécuter tablurio-article-hebdo.
---

# Action SEO hebdomadaire Tablurio

Objectif : **des clients payants venus du référencement naturel**, pas des pages ni des impressions.
ICP : musiciens qui veulent jouer un morceau précis et ne trouvent pas (ou ne veulent pas relever) sa partition / sa tablature : reprise, riff, solo, live, morceau rare.

Chaque lundi tu fais **une seule action**, celle qui a le meilleur potentiel commercial démontrable. Créer une page n'est qu'une option parmi sept. « Ne rien publier » est une réponse valable : on ne publie pas parce qu'on est lundi.

## Fichiers de référence (à lire au début de chaque exécution, dans cet ordre, sans relire le reste du site)

1. `content/seo/SEO-PROGRESS.md` : état du chantier, problèmes connus, décisions déjà prises.
2. `content/seo/scoring.md` : grille de score sur 100 et critères bloquants.
3. `content/seo/backlog.md` : opportunités dédupliquées, avec leur statut.
4. Historique des actions : `historique-seo.md` du dépôt privé `Guyguy25/tablurio-seo-data` s'il est accessible, sinon `content/seo/actions.md`.
5. `content/editorial/voix-tablurio.md` (ton, promesses autorisées, interdits) et `content/editorial/calendrier.md` (articles publiés).

Ces fichiers sont ta seule mémoire. Ne refais pas une recherche déjà consignée dedans.

## Étape A — Données de la semaine

**Search Console (gratuit).** Ajoute le dépôt privé `Guyguy25/tablurio-seo-data` à la session (outil add_repo, accès lecture) et lis `gsc/latest.md` (résumé) ; ouvre `gsc/snapshots/<date>.json` seulement si un chiffre précis manque. L'instantané est produit chaque lundi à 5 h 40 par une GitHub Action (voir `content/seo/README-gsc.md`). Données définitives uniquement ; la fenêtre (7, 14 ou 28 jours) est adaptée à l'âge du domaine et indiquée en tête du résumé. Si le dépôt est inaccessible ou que `latest.md` a plus de 8 jours, dis-le dans la PR et continue sans inventer de chiffres.

**Conversions.** Les ventes par page SEO sont dans l'admin (onglet Tunnel → « Pages SEO »), pas dans la Search Console. Tu n'y as pas accès : demande à Tanguy de recopier le tableau dans `historique-seo.md` quand une décision en dépend, et ne présume jamais qu'une page convertit.

**Règles de lecture.**
- Une requête sans impression n'est pas une page désindexée. Une baisse sur moins de 14 jours n'est pas un signal. Corrélation ≠ cause.
- Une mise à jour Google ne s'invoque que si elle figure sur le tableau officiel (status.search.google.com).
- Ne modifie pas une page déjà optimisée tant que sa mesure J28 n'est pas disponible (voir Étape G), sauf erreur factuelle ou technique.

## Étape B — Les 7 actions possibles

1. Corriger un problème technique (indexation, canonical, hreflang, sitemap, rendu, lien cassé).
2. Optimiser une page existante (title, meta, H1, intro, CTA, FAQ) sur des requêtes déjà en position 4–20.
3. Enrichir un contenu existant (exemples réels, limites, démonstration, comparatif à jour).
4. Améliorer le maillage interne (liens depuis les guides vers la page commerciale qui convertit).
5. Créer une nouvelle page commerciale (intention transactionnelle distincte, fonctionnalité réellement disponible).
6. Créer un article informationnel (seulement s'il alimente une page commerciale).
7. Ne rien publier cette semaine.

Ordre de préférence à score égal : 1 > 2 > 4 > 3 > 5 > 6. Une action technique confirmée passe toujours en premier.

## Étape C — Scorer et choisir

Pour 3 à 5 candidats (issus de `gsc/latest.md`, du backlog et des problèmes ouverts de SEO-PROGRESS), applique `content/seo/scoring.md`. Écris la grille de chacun dans la PR, avec la donnée qui justifie chaque note. Un critère inconnu reçoit la note prudente indiquée dans la grille, jamais une note favorable par défaut. Un critère bloquant élimine le candidat.

Choisis le meilleur score ≥ 60. Si aucun candidat n'atteint 60, l'action de la semaine est « ne rien publier » : mets à jour l'historique et le backlog, ouvre une PR de suivi (fichiers de contenu seulement) et explique pourquoi.

## Étape D — Où vivent les pages (ne rien réinventer)

Site en HTML statique généré.
- **Articles** : `dev/articles.mjs`, tableau `ARTICLES` (`id`, `tools`, `date`, `updated` facultatif, `minutes`, blocs `fr` et `en` avec slug, title, description, nav, h1, lead, teaser, toc, body = `[titre H2, html]`, faq = `[question, réponse]`, champs CTA). Copie la forme d'un article existant. Pour une mise à jour, ajoute ou change `updated: 'AAAA-MM-JJ'` : le sitemap et `dateModified` le reprennent.
- **Pages outils** : FR dans `dev/build-seo-pages.mjs` (`PAGES`), EN dans `dev/seo-pages-en.mjs` (`PAGES_EN`), accueil EN dans `dev/home-en.mjs`.
- **Pages publiques de l'app** (`/`, `/tarifs`, `/fonctionnalites`, `/resultats`, `/faq`, `/legal`) : `index.html`. Leur `<head>` par route vient de `lib/spa-head.js` ; `dev/build-spa-pages.js` écrit `outils/app/*.html` (lancé à chaque déploiement). Après toute modification de `index.html`, relance `node dev/build-spa-pages.js` et commite les copies (un test échoue sinon). Ne jamais ajouter de fichier dans `api/` ni de middleware : le plan Vercel est limité à 12 fonctions, toutes utilisées.
- **Génération** : `npm ci` puis `node dev/build-seo-pages.mjs`. Régénère `outils/**`, `outils/blog/routes.json`, `sitemap.xml` et `assets/landing.css`. Ne modifie jamais ces fichiers à la main.
- Le générateur est synchronisé avec les pages en ligne (15/12/2026) : une régénération ne doit changer que ce que tu as modifié dans les sources, plus les blocs « guides liés », hubs et sitemap. Seule exception : `git checkout -- assets/landing.css` (non commité). Si d'autres pages changent, c'est que quelqu'un a modifié une page générée à la main : reporte la modification dans la source au lieu de l'annuler.
- **Nouvelle route** : deux réécritures dans `vercel.json` (`rewrites`, avec les autres routes du blog ou des outils) : `/apprendre/<slug-fr>` → `/outils/blog/apprendre/<slug-fr>.html` et `/en/learn/<slug-en>` → `/outils/blog/en/learn/<slug-en>.html` (ou `/<slug>` → `/outils/<slug>.html` pour une page outil). Sans ça : 404.
- **Bilingue** : chaque page a sa version FR et EN, adaptée au marché (mot-clé propre à chaque langue), pas traduite mot à mot. Si une seule langue a une demande démontrée, la page de l'autre langue reste courte et honnête plutôt que gonflée.
- **Hub « Bientôt »** : retire le sujet de `HUBS.fr.soon` / `HUBS.en.soon` une fois publié.

## Étape E — Produire

Avant toute création, vérifie et écris dans la PR : page inexistante (grep des slugs et titres, et tableau « Intentions déjà couvertes » de `content/editorial/calendrier.md` : une intention qui y figure ne justifie jamais une nouvelle page), intention distincte de chaque page proche, absence de cannibalisation (requêtes partagées dans `gsc/latest.md`), fonctionnalité réellement disponible (instruments : guitare, piano, voix ; basse en bêta ; sources : YouTube, Spotify, Deezer, fichier audio), et s'il vaut mieux enrichir une page existante.

Recherche, seulement si l'action la demande : `seo-content-brief` (top 5 Google du marché ciblé), `seo-competitor-pages` pour un comparatif. **Toute affirmation sur un concurrent se vérifie sur son site le jour même** et la page indique la date de vérification. Ne dis jamais qu'un concurrent n'a pas une fonctionnalité sans l'avoir vérifié ; dis aussi où il est meilleur.

Valeur originale obligatoire : test réel avec Tablurio, capture réelle de l'outil, exemple autorisé (domaine public ou mélodie originale), démonstration avant/après, limites constatées. Si tu ne peux pas produire une capture ou un test, laisse un commentaire HTML `<!-- À FAIRE Tanguy : capture … -->` et liste-le dans la PR.

Interdits : intro générique, remplissage, superlatifs, promesse de transcription parfaite, faux témoignages, statistiques inventées, comparatif non daté, page obtenue en changeant quelques mots d'une autre, « gratuit » sans préciser que seuls les aperçus de 30 s le sont, tarifs dans un article (hors comparatif).

Rédaction : `brand-voice` avec `voix-tablurio.md`. Longueur dictée par l'intention. Un CTA principal vers l'outil qui correspond à l'intention, un en fin de page.

## Étape F — Contrôle avant PR

1. `editorial-qa` : brief, voix, exactitude (chaque fait vérifiable a sa source), audit « contenu IA ».
2. `seo-onpage` : un seul H1, title et meta qui décrivent honnêtement la page (les longueurs sont des repères, pas des règles Google), slug court, alt, liens internes sortants **et entrants** (au moins 2 pages pertinentes pointent vers la page), schema Article/FAQPage si FAQ.
3. Technique : `npm ci && node dev/build-seo-pages.mjs` sans erreur ; `node --test tests/*.test.js` sans échec ; pages générées présentes ; URL dans `sitemap.xml` ; canonical auto-référente ; hreflang FR↔EN réciproques ; réécritures `vercel.json` présentes ; `git diff` limité à ce qui est attendu (voir Étape D).

## Étape G — Historiser (obligatoire, même pour « ne rien publier »)

Ajoute une entrée à `historique-seo.md` (dépôt privé ; sinon `content/seo/actions.md`, sans chiffres Search Console) :

```
## AAAA-MM-JJ — <type d'action> — <URL>
- Mot-clé principal / secondaires :
- Intention :
- Score : xx/100 (détail : ICP x, intention x, demande x, position x, valeur x, produit x)
- Pourquoi cette action plutôt qu'une autre :
- Modifications :
- Avant (fenêtre de N jours) : impressions, clics, position, CTR de la page et des requêtes visées
- J14 : (à remplir) · J28 : (à remplir) · J60 : (à remplir)
```

Au début de chaque exécution, remplis les mesures J14 / J28 / J60 arrivées à échéance à partir de `gsc/latest.md` ou des instantanés, puis écris en une ligne ce que tu en conclus. Ajuste le backlog en conséquence (une famille de pages qui progresse remonte, une famille qui stagne à J60 descend). Ne retouche pas une page avant sa mesure J28.

Mets aussi à jour `content/seo/backlog.md` (statut), `content/editorial/calendrier.md` (si un article est publié) et la section « Prochaine action » de `SEO-PROGRESS.md`.

## Étape H — Livraison

- Branche `seo/<aaaa-mm-jj>-<slug-ou-action>`, PR intitulée `SEO hebdo : <action> — <page>`, avec : données utilisées, grille de score des candidats, choix et raison, vérifications de l'Étape E, sources, « À vérifier par Tanguy ».
- **Publication automatique (choix de Tanguy)** : merge (squash) uniquement si TOUT est vert (build, tests, pages, sitemap, diff attendu, aucun fait incertain, aucune capture manquante annoncée dans la page). Sinon laisse la PR ouverte et explique pourquoi. Une PR « ne rien publier » (fichiers de suivi uniquement) peut être mergée.
- Après le merge, attends ~3 minutes puis vérifie que les nouvelles URL répondent (pas de 404) ; signale-le sinon.
