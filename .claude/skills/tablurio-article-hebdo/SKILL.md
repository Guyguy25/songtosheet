---
name: tablurio-article-hebdo
description: Produit l'article de blog SEO hebdomadaire de tablurio.com (choix du sujet, recherche concurrentielle, brief, rédaction FR, QA, Pull Request). Utiliser quand on demande l'article de la semaine, l'article hebdo ou d'exécuter tablurio-article-hebdo.
---

# Article hebdomadaire Tablurio

Objectif : UN article par semaine, meilleur que le top 3 Google FR sur son sujet, qui amène des musiciens vers l'outil Tablurio (lien YouTube / Spotify / Deezer → partition ou tablature en ~30 s).
Qualité > volume. Si tu hésites entre « publier vite » et « publier mieux », choisis mieux.

## Fichiers de référence (à lire en premier, à chaque exécution)

- `content/editorial/voix-tablurio.md` : cible, ton, promesses autorisées, interdits, CTA.
- `content/editorial/calendrier.md` : sujets déjà publiés, sujets à faire, journal des exécutions.

Chaque exécution repart de zéro : ces deux fichiers sont ta seule mémoire. Mets à jour `calendrier.md` à la fin.

## Étape 0 — Où vivent les articles (blog existant, ne rien réinventer)

Le blog existe déjà : hub FR `/apprendre`, hub EN `/en/learn`. Le site est en HTML statique généré.
- **Source des articles** : `dev/articles.mjs`, tableau `ARTICLES`. Chaque article = une entrée avec `id`, `tools` (slugs FR des pages outils liées, ex. `tablature-guitare`, `partition-piano`, `youtube-en-partition`), `date` (AAAA-MM-JJ), `minutes`, et deux blocs `fr` et `en` (slug, title, description, nav, h1, lead, teaser, toc, body = liste de `[titre H2, html]`, faq = liste de `[question, réponse]`, champs CTA). Copie exactement la forme d'un article existant, y compris tous les champs CTA.
- **Génération** : `npm ci` puis `node dev/build-seo-pages.mjs`. Ça régénère `outils/blog/**`, `outils/blog/routes.json`, `sitemap.xml` et `assets/landing.css`. Ne modifie jamais ces fichiers générés à la main.
- **Routes** : ajoute à la main dans `vercel.json` (tableau `rewrites`, à la suite des autres routes du blog) deux réécritures : `/apprendre/<slug-fr>` → `/outils/blog/apprendre/<slug-fr>.html` et `/en/learn/<slug-en>` → `/outils/blog/en/learn/<slug-en>.html`. Sans ça la page renvoie une 404.
- **Bilingue** : chaque article a sa version FR (principale, écrite en premier) et sa version EN (adaptation naturelle pour un public anglophone, pas une traduction mot à mot, avec un mot-clé EN choisi pour la recherche anglophone).
- **Hub « Bientôt »** : si le sujet publié figure dans `HUBS.fr.soon` / `HUBS.en.soon`, retire-le des deux listes.
- Les illustrations sont des SVG générés dans le script ; pour une tablature d'exemple utilise le helper `tab([...])` déjà présent dans `articles.mjs`.

## Étape 1 — Choisir le sujet

Ordre de priorité :
1. Si un accès Search Console est disponible (MCP ou skill), requêtes où tablurio.com est en position 8–20 avec des impressions : un article qui cible précisément cette requête.
2. Sinon, le premier sujet « À faire » de `calendrier.md`.
3. Sinon, utilise le skill `seo-keyword` pour proposer 5 sujets à intention informationnelle ou commerciale liés à Tablurio, choisis le meilleur et ajoute les 4 autres dans « À faire ».

Interdits : un sujet déjà publié, un sujet sans lien naturel avec l'outil, un mot-clé qui cannibalise une page existante (vérifie les pages du site).

## Étape 2 — Recherche concurrentielle et voix des musiciens

- Utilise le skill `seo-content-brief` (mode « new page ») sur le mot-clé choisi : top 5 Google FR, notes Depth/Formatting/SEO/UX, trous de contenu (topic, depth, quality gaps).
- Si le sujet compare des outils, appuie-toi sur `seo-competitor-pages` (concurrents typiques : Songsterr, Ultimate Guitar, Moises, Klangio, Chordify, Musescore). Reste factuel et vérifiable, aucun dénigrement.
- Voix des musiciens : cherche les vraies questions et frustrations sur Reddit (r/guitare, r/Guitar, r/guitarlessons, r/piano), forums (ex. Guitariste.com, Audiofanzine) et commentaires YouTube. Note 3 à 5 formulations réelles (paraphrasées) à traiter dans l'article.

## Étape 3 — Brief

Rédige un brief court : intention de recherche, mot-clé principal, 3–6 secondaires, angle différenciant (ce que le top 3 ne fait pas), plan H2/H3 avec nombre de mots par section, questions de la FAQ, 2–3 liens internes vers des pages existantes de tablurio.com, CTA.

## Étape 4 — Rédaction

- Français naturel, tutoiement ou vouvoiement selon `voix-tablurio.md`. Applique le skill `brand-voice` avec ce fichier comme référence.
- Longueur : celle qu'exige l'intention (souvent 1 200–2 000 mots), jamais du remplissage.
- Concret : exemples de morceaux, étapes, captures ou schémas suggérés (indique-les en commentaire si tu ne peux pas les produire).
- Intègre Tablurio là où il résout vraiment le problème, pas dans chaque paragraphe. Un CTA principal vers l'outil, un en fin d'article.
- Aucune statistique, citation ou fait non vérifié. Si tu cites un chiffre, il doit venir d'une source consultée ; mets la source.
- Pas de tarifs dans l'article.

## Étape 5 — Contrôle qualité

1. `editorial-qa` : respect du brief, voix, exactitude, structure, audit « contenu IA » (supprime tournures génériques, listes creuses, phrases d'intro vides, « dans cet article nous allons voir »).
2. `seo-onpage` : title (≤ 60 caractères), meta description (≤ 155), un seul H1, hiérarchie Hn, slug court, attributs alt, liens internes, schema Article + FAQPage si une FAQ existe.
3. Build : `npm ci && node dev/build-seo-pages.mjs` doit passer sans erreur, puis vérifie que `outils/blog/apprendre/<slug-fr>.html` et `outils/blog/en/learn/<slug-en>.html` existent, que les deux URL sont dans `sitemap.xml`, et que `git diff` ne touche aucune page existante en dehors de ce que la régénération change normalement (hub, sitemap, pages outils liées qui listent les guides). Lance aussi `node --test tests/*.test.js` (tout doit passer). Attention : la régénération modifie aussi `assets/landing.css` et le paramètre `site-ui.css?v=` de pages sans rapport ; ne committe pas ces changements-là (`git checkout --` sur ces fichiers) et garde `site-ui.css?v=` identique aux pages existantes dans les nouveaux fichiers, pour ne rien changer visuellement au reste du site. Ne livre jamais une PR qui casse le build.

## Étape 6 — Livraison

- Crée une branche `article/<aaaa-mm-jj>-<slug>`.
- Ne modifie à la main que : `dev/articles.mjs` (nouvelle entrée, éventuellement liste « Bientôt »), `vercel.json` (deux réécritures) et `calendrier.md`. Commite aussi les fichiers régénérés par le script. Aucun changement visuel sur les pages existantes.
- Mets à jour `calendrier.md` : déplace le sujet dans « Publiés » (date, slug, mot-clé), ajoute une ligne au journal.
- Ouvre une Pull Request intitulée `Article hebdo : <titre>` avec en description : le brief, les concurrents analysés et leurs faiblesses, les sources, et une liste « À vérifier par Tanguy » (faits incertains, visuels à ajouter).
- **Publication automatique (choix de Tanguy)** : merge toi-même la PR (squash) uniquement si TOUT est vert : build OK, `node --test tests/*.test.js` sans échec, les deux pages générées, les deux URL dans le sitemap, et aucune page existante modifiée en dehors des blocs « guides liés ». Si un seul point échoue ou si tu as un doute sur un fait, NE merge PAS : laisse la PR ouverte et explique pourquoi.
- Après le merge, attends ~3 minutes le déploiement Vercel puis vérifie que `https://tablurio.com/apprendre/<slug-fr>` et `https://tablurio.com/en/learn/<slug-en>` répondent bien (pas de 404). Si ce n'est pas le cas, signale-le dans ton message final.
