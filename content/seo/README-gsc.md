# Search Console gratuite pour l'agent SEO

Principe : une GitHub Action lit l'API officielle Google Search Console chaque lundi à 5 h 40 (lecture seule, gratuite) et enregistre un instantané dans un **dépôt privé**. L'agent SEO du lundi lit ce dépôt. Pas d'OpenSEO, pas de crédit, aucune clé dans un dépôt.

Pourquoi un dépôt privé : `Guyguy25/songtosheet` est public ; les requêtes et les clics n'ont rien à y faire. Les Actions d'un dépôt privé sont gratuites dans la limite de 2 000 min/mois (ce job dure environ 1 min par semaine).

Fichiers ici : `gsc_snapshot.py` (le script) et `gsc-workflow.yml` (le workflow à copier).

## Mise en place (une fois, ~15 min, à faire par Tanguy)

1. **Projet Google Cloud** : https://console.cloud.google.com → créer un projet « tablurio-seo » (aucune carte bancaire nécessaire pour cette API).
2. **Activer l'API** : APIs & Services → Library → « Google Search Console API » → Enable.
3. **Compte de service** : IAM & Admin → Service Accounts → Create (nom « gsc-reader », aucun rôle). Ouvre-le → Keys → Add key → JSON. Le fichier téléchargé est la clé : ne le mets dans aucun dépôt, supprime-le après l'étape 6.
4. **Donner l'accès à la propriété** : Search Console → Paramètres → Utilisateurs et autorisations → Ajouter un utilisateur → l'adresse e-mail du compte de service (…@….iam.gserviceaccount.com), autorisation **Restreinte** (lecture seule).
5. **Dépôt privé** : sur GitHub, créer `Guyguy25/tablurio-seo-data` (Private). Y ajouter le fichier `.github/workflows/gsc.yml` avec le contenu de `gsc-workflow.yml`.
6. **Secret** : dans ce dépôt privé → Settings → Secrets and variables → Actions → New repository secret `GSC_SERVICE_ACCOUNT_JSON` = tout le contenu du fichier JSON.
7. **Propriété** : si ta propriété Search Console est de type « Préfixe d'URL » et non « Domaine », ajoute une variable (onglet Variables) `GSC_SITE_URL` = `https://tablurio.com/`. Sinon rien à faire (`sc-domain:tablurio.com` par défaut).
8. **Test** : onglet Actions → « Search Console » → Run workflow. Le dépôt doit recevoir `gsc/latest.md` et `gsc/snapshots/<date>.json`.
9. **Accès de l'agent** : vérifier que l'application GitHub de Claude a accès au nouveau dépôt (sinon l'agent le signalera dans sa PR).

## Comportement

- Données **définitives** seulement (`dataState=final`), fenêtre qui finit 3 jours avant l'exécution.
- Fenêtres : 28 jours si le domaine a ≥ 56 jours de données, 14 jours si ≥ 28, sinon 7. La fenêtre précédente de même taille sert de comparaison.
- Cache : si l'instantané de la même date existe déjà, aucune requête n'est faite.
- `latest.md` contient : totaux, FR/EN, pages, opportunités (positions 4–20), requêtes partagées entre pages (cannibalisation), émergentes, en baisse, disparues, pays, appareils.
- Historique : un JSON par semaine dans `gsc/snapshots/`, jamais écrasé.
- Test hors ligne : `GSC_FAKE_DATA=fichier.json GSC_TODAY=2026-12-15 OUT_DIR=/tmp/gsc python3 gsc_snapshot.py`.
