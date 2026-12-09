# FC Vacresse — site (Astro) + Google Sheet

Le site est statique. Les contenus (matchs, événements, effectifs, personnes, photos, sponsors, diaporama, FAQ) sont lus dans un **Google Sheet** à chaque construction du site. Plus de Supabase, plus de /admin.

## 1. Mettre le classeur en ligne
1. Google Drive > Nouveau > Importer un fichier > `FC-Vacresse-Admin.xlsx`, puis l'ouvrir avec Google Sheets (ou Fichier > Importer > Remplacer le classeur).
2. Onglet **Clubs** : coller la liste des clubs de la région (colonnes : Club · Adresse du terrain · Logo facultatif).
3. Partager > « Tous les utilisateurs disposant du lien » > **Lecteur** (le site lit le classeur en lecture seule). Ajouter chaque administrateur par e-mail en **Éditeur**.
4. Copier l'identifiant du classeur : dans l'URL `https://docs.google.com/spreadsheets/d/XXXXXXXX/edit`, c'est `XXXXXXXX`.

## 2. Brancher le site (Vercel > Settings > Environment Variables)
- `SHEET_ID` = identifiant du classeur
Puis redéployer. Si le classeur est illisible, la construction échoue et l'ancien site reste en ligne (pas de site vide publié par erreur).
Les variables `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `PUBLIC_DEMO` ne servent plus : les supprimer.

## 3. Mise à jour automatique
1. Vercel > Settings > Git > Deploy Hooks > créer un hook (branche principale) et copier l'URL.
2. Dans le classeur : Extensions > Apps Script > coller `Code.gs`, puis créer un fichier HTML nommé `Upload` et y coller `Upload.html` > enregistrer > recharger le classeur.
3. Menu **Site** > « Configurer le lien de mise à jour » (coller l'URL) > « Activer la mise à jour automatique » (accepter les autorisations Google la première fois).
Ensuite : toute modification du classeur met le site à jour en 10 minutes au plus. Menu Site > « Mettre à jour maintenant » pour forcer.

## 4. Photos et logos
Menu **Site > Ajouter une photo** : sélectionner la cellule (colonne Photo / Image / Logo), choisir le fichier ; il est réduit, rangé dans le dossier Drive « Photos site » et son lien est écrit dans la cellule. Un lien Drive collé à la main fonctionne aussi. Photos de mineurs : seulement avec l accord des parents.

## 5. Test en local
`npm install` puis `SHEET_ID=xxxx npm run dev`. Sans `SHEET_ID`, le site s'affiche vide (aucune donnée fictive).
