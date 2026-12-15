# Grille de score des opportunités SEO (sur 100)

Sert à l'action hebdomadaire (skill `tablurio-article-hebdo`, étape C). Chaque note s'appuie sur une donnée écrite dans la PR.
**Donnée inconnue = note prudente** (indiquée ci-dessous), jamais une note favorable par défaut.

| Critère | Points | Comment noter |
|---|---|---|
| Pertinence ICP | 20 | 20 : un musicien qui veut jouer un morceau précis (« youtube to guitar tabs », « tablature introuvable »). 10 : musicien en apprentissage général (« lire une tab »). 0 : production musicale, DAW, curiosité. |
| Intention commerciale | 25 | 25 : veut un outil maintenant (« generator », « converter », « en tablature »). 15 : compare des outils (« alternative à X »). 5 : informationnel relié au produit. 0 : informationnel sans lien. |
| Demande observée | 15 | 15 : impressions Search Console sur la requête ou la page (≥ 20 sur la fenêtre). 8 : impressions faibles (3–19) ou volume externe estimé ≥ 100/mois. 3 : volume estimé seulement, < 100. **Inconnu : 0.** |
| Capacité à se positionner | 15 | 15 : déjà en position 4–20 sur la requête. 8 : SERP où des petits sites (< 30 domaines référents) sont dans le top 10. 3 : top 10 dominé par des acteurs établis. **Non vérifié : 3.** |
| Valeur originale | 10 | 10 : test réel, capture, exemple avant/après que les concurrents n'ont pas. 5 : synthèse vérifiée mais sans preuve propre. 0 : rien de plus que le top 3. |
| Cohérence produit | 10 | 10 : fonctionnalité disponible et fiable (guitare, piano, voix ; YouTube, Spotify, Deezer, fichier). 4 : bêta (basse). 0 : non disponible. |
| Effort / risque | 5 | 5 : modification ciblée, réversible. 3 : nouvelle page simple. 0 : refonte d'une page qui marche. |

Pourquoi ces poids : l'objectif est la vente, donc intention + ICP pèsent 45 points ; la demande observée (Search Console) compte plus que les volumes estimés, peu fiables sur un domaine jeune ; « Effort / risque » protège les pages qui fonctionnent déjà (ex. /en/youtube-to-sheet-music).

Seuil d'action : **60**. En dessous, rien n'est publié cette semaine.

## Critères bloquants (le candidat est éliminé)

- Cannibalisation avérée (une page existante vise la même intention) sans plan de résolution : fusion, redirection ou différenciation écrite.
- Fonctionnalité non disponible (ex. batterie, violon) ou bêta présentée comme stable.
- Contenu dupliqué ou quasi dupliqué d'une page existante (y compris l'autre langue traduite mot à mot sans demande).
- Affirmation invérifiable (chiffre, précision, fonctionnalité d'un concurrent) non vérifiée le jour même.
- Aucune valeur originale possible cette semaine.
- Risque juridique : partition ou tablature d'un morceau protégé publiée en entier, logo ou nom d'artiste utilisé comme argument, téléchargement présenté comme libre de droits.
- Problème d'indexabilité non résolu sur la page ou son modèle (noindex, canonical vers une autre URL, 404, absente du sitemap).
- Page déjà modifiée il y a moins de 28 jours (sauf correction factuelle ou technique).
