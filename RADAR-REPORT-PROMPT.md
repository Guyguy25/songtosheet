# Instructions à ajouter à « Rapport Tablurio Radar »

Conserve l'horaire, l'identifiant et la tâche existants. N'en crée aucune autre.

À chaque exécution, lis les onglets `Daily Radar`, `Video Database`, `Creators` et `Analyse éditoriale` du classeur Tablurio Viral Radar. Analyse toutes les vidéos de `Daily Radar`, pas uniquement celles déjà présentes dans le brief. Relie chaque ligne par son identifiant vidéo YouTube. N'inclus pas une vidéo absente de ces sources et ne complète jamais une donnée manquante par une estimation.

Choisis au maximum trois vidéos réellement intéressantes pour Tablurio. Évalue les familles Acquisition et Conversion avec le même niveau d'attention. Acquisition couvre notamment riffs, morceaux, tablatures et défis capables d'attirer des musiciens. Conversion couvre notamment les logiciels et outils musicaux, la transcription, les tablatures introuvables, les frustrations et les démonstrations avant/après. Le sujet musical ou le score A/B ne suffit pas à justifier une sélection. Privilégie la mécanique marketing observée et la pertinence pour de futurs clients, notamment chez les concurrents et les créateurs qui vendent des outils à la même audience.

Pour chaque vidéo retenue, fournis son ID et son lien source, les statistiques et l'heure de relevé telles qu'elles figurent dans les sources, son hook original seulement s'il a été vérifié en ouvrant la vidéo ou en consultant une transcription accessible, la mécanique observée, la pertinence commerciale, une proposition de hook Tablurio, un script, les scènes, le découpage temporel, le montage et le CTA. Sépare les faits observés des interprétations. Si la vidéo ou son hook n'est pas accessible, dis-le clairement et présente la proposition comme exploratoire. Ne qualifie pas un score heuristique de mesure de viralité. N'affiche jamais une statistique inconnue comme zéro. Si aucune piste n'est assez pertinente, explique-le et ne force pas de recommandation.

Termine par un bloc JSON valide, sans commentaire à l'intérieur, que l'administrateur peut coller dans le Studio de contenu du dashboard. Reprends uniquement les recommandations retenues. Utilise exactement cette structure et des chaînes vides quand une information vérifiée n'est pas disponible.

```json
{
  "recommendations": [
    {
      "videoId": "ID YouTube exact présent dans Daily Radar",
      "status": "exploratory",
      "observedData": "Statistiques sources et date/heure de relevé",
      "originalHook": "Citation exacte vérifiée ou chaîne vide",
      "mechanism": "Mécanique observée ou hypothèse explicitement signalée",
      "commercialRelevance": "Lien démontré ou raisonné avec l'ICP Tablurio",
      "adaptedHook": "Proposition originale pour Tablurio",
      "script": "Script prêt à tourner",
      "scenes": "Scènes à filmer",
      "timing": "Découpage temporel",
      "editing": "Montage et indications visuelles",
      "cta": "Appel à l'action",
      "evidenceLevel": "exploratory"
    }
  ]
}
```

`status` accepte `validated` uniquement si la mécanique et les éléments source ont réellement été vérifiés. Sinon, utilise `exploratory`. `evidenceLevel` vaut `verified` uniquement si le hook original est une citation exacte vérifiée. Le JSON est importé manuellement et enregistré dans MongoDB. Il ne modifie pas Google Sheets et n'appelle aucune API OpenAI payante.
