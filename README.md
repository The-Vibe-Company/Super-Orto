# Super Orto

[Ouvrir Super Orto](https://super-orto-production.up.railway.app)

Logiciel web en français pour essayer les parcours d’un cabinet d’orthodontie. Le planning interactif de la page d’accueil se manipule sans compte.

**Environnement de démonstration.** Utiliser exclusivement des patients et des documents fictifs. L’hébergement de données de santé réelles n’est pas validé. Aucune connexion à l’Assurance Maladie.

## Lancer la vitrine

Avec Node 24, exécuter `npm ci`, puis `npm run dev:web`. La vitrine est sur [le port 5179](http://127.0.0.1:5179). Lancer `npm run test:e2e` dans un second terminal avec Chromium installé.

Le déploiement Railway utilise le Dockerfile, le port fourni par Railway et le contrôle de disponibilité `/api/health`.
