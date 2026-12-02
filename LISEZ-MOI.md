# Site de présentation — mise en ligne sur GitHub Pages

## 1. À compléter avant de publier
Ouvre `site-config.js` (réglages) :
- `email` : ton adresse e-mail, et `phone` si tu veux (affichés dans la section Contact) ;
- `product` : le nom du produit ;
- Les mentions légales (obligatoires sur un site professionnel en France) : à ajouter en bas de page selon ton statut.
- Texte « Hébergement et protection des données » de la FAQ : à préciser avant la mise en service.

## 2. Mettre sur GitHub
1. Sur github.com : New repository, nom `site-presentation`, Public.
2. Dans ce dossier, PowerShell :
```
git init
git add .
git commit -m "Site de presentation"
git branch -M main
git remote add origin https://github.com/TON-COMPTE/site-presentation.git
git push -u origin main
```
3. Sur GitHub : Settings > Pages > Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.
4. Après quelques minutes, le site est sur `https://TON-COMPTE.github.io/site-presentation/`.

## 3. Brancher ton domaine
1. Prends le domaine gratuit via le GitHub Student Pack (education.github.com/pack > Name.com ou Namecheap). Vérifie le prix de renouvellement avant de valider.
2. Chez le registrar, DNS du domaine : quatre enregistrements A pour `@` vers 185.199.108.153, 185.199.109.153, 185.199.110.153 et 185.199.111.153, et un CNAME `www` vers `TON-COMPTE.github.io` (vérifie ces adresses dans la documentation GitHub Pages avant de les saisir).
3. GitHub : Settings > Pages > Custom domain : écris ton domaine, puis coche « Enforce HTTPS » quand c'est possible (peut prendre un moment).
