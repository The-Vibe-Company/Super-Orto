# Super Orto

[Site](https://super-orto-production.up.railway.app/) · [Galerie 3D](https://super-orto-production.up.railway.app/galerie) · [Essai sans inscription](https://super-orto-production.up.railway.app/demo) · [Créer un compte](https://super-orto-production.up.railway.app/inscription) · [Connexion](https://super-orto-production.up.railway.app/connexion) · [Présentation à emporter](https://super-orto-production.up.railway.app/presentation)

Super Orto est une application web en français pour essayer la gestion d’un cabinet d’orthodontie. Elle réunit agenda, accueil, dossiers, suivi des traitements, échanges avec les familles, équipe, honoraires, stocks et laboratoire.

**Démonstration uniquement. Utiliser exclusivement des patients et documents fictifs.** Le périmètre d’hébergement de données de santé réelles n’a pas été validé. La télétransmission et les services de l’Assurance Maladie ne sont pas connectés. Voir [la couverture fonctionnelle et les limites](docs/COUVERTURE.md).

## Découvrir en cinq minutes

Pour une démonstration sur place, [télécharger le dossier complet de 42 Mo](https://super-orto-production.up.railway.app/super-orto-kit.zip). Décompresser le ZIP et ouvrir `Super-Orto.html` dans le navigateur d’un ordinateur. Le dossier contient aussi la bande-annonce dans les deux orientations, ses sous-titres, l’image de la carte Nébuleuse et deux planches à imprimer. La [fiche A4 de deux pages](https://super-orto-production.up.railway.app/super-orto-visite.pdf) permet de lancer la démo libre ou un des trois parcours avec un code QR.

Pour donner le lien à quelqu’un, [ouvrir la carte 3D](https://super-orto-production.up.railway.app/carte?matiere=nebuleuse), la retourner et scanner le QR code. Il ouvre la démo publique. Le bouton « Télécharger » propose l’image et deux formats d’impression. Dans le logiciel, [la carte des premières visites](https://super-orto-production.up.railway.app/app/familles/premiere-visite) ouvre les disponibilités de la page publiée par le cabinet.

1. Faire pivoter le [cristal](https://super-orto-production.up.railway.app/), passer en [Nébuleuse](https://super-orto-production.up.railway.app/?sculpture=nebuleuse.0) avec la quatrième bille, choisir « Déployer » et régler l’ouverture des [onze lamelles](https://super-orto-production.up.railway.app/?sculpture=cristal.100). Ouvrir la [galerie 3D](https://super-orto-production.up.railway.app/galerie), puis visiter [la salle de soins au coucher du soleil](https://super-orto-production.up.railway.app/cabinet-3d?piece=soins&heure=soir).
2. Ouvrir [le cabinet temporaire](https://super-orto-production.up.railway.app/demo?module=journee). Il contient 16 dossiers fictifs et expire après deux heures. Pour garder son travail entre deux sessions, créer un compte séparé. Les données de l’essai temporaire restent dans l’essai.
3. Depuis la journée, ouvrir l’agenda et la salle d’attente. Essayer Ctrl K ou ⌘ K avec « Contrôle Louise mardi à 14 h », puis lire les horaires proposés. Seule la validation du formulaire crée le rendez-vous.
4. Saisir « Schéma 3D de Louise », sélectionner des dents, renseigner un repère et ouvrir « Versions ». Essayer aussi « Présenter Louise » pour préparer une explication au fauteuil.
5. Ouvrir l’aide avec F1. Pour essayer les imports avec un compte personnel, utiliser les fichiers fictifs proposés dans « Reprise ». Le responsable peut aussi charger les exemples depuis Paramètres → Cabinet.

Depuis le [cabinet en 3D](https://super-orto-production.up.railway.app/#pavillon), choisir [« Sur mon bureau »](https://super-orto-production.up.railway.app/miniature). Sur ordinateur, faire tourner la maquette de 36 cm, essayer le [coucher de soleil](https://super-orto-production.up.railway.app/miniature?heure=soir), puis scanner le code QR avec un téléphone. La réalité augmentée utilise la visionneuse du téléphone quand elle est disponible. La vue Web reste accessible sans caméra.

Sur [l’accueil interactif](https://super-orto-production.up.railway.app/#fauteuils), cliquer sur « Passage suivant » pour rejoindre Zoé. Passer de deux fauteuils à un seul, puis revenir à deux. La vue retrouve le même passage dans les deux organisations, avec neuf rendez-vous et les mêmes durées. L’essai est local et ne nécessite aucun compte.

Dans l’[agenda de la démo](https://super-orto-production.up.railway.app/demo?module=agenda), ouvrir « Passages → Essayer sur deux fauteuils » et lancer la lecture. À 9 h 10, le praticien rejoint Zoé au fauteuil 2 avant de revenir vers Jade à 9 h 30. L’[exemple en 3D](https://super-orto-production.up.railway.app/app/passages?exemple=1) est aussi accessible après connexion.

Dans les [disponibilités de la démo](https://super-orto-production.up.railway.app/demo?module=disponibilites), ouvrir « Temps praticien ». Réserver cinq minutes au début et à la fin d’une séance de vingt minutes, puis examiner les heures sur la grille. Le fauteuil reste réservé pendant toute la séance. Les [exemples de passages](docs/COUVERTURE.md#organiser-les-passages-du-praticien) expliquent comment faire venir deux enfants à la même heure.

Ouvrir les [départs de la démo](https://super-orto-production.up.railway.app/demo?module=departs). Vérifier le prochain rendez-vous de Jade et ouvrir sa carte à scanner. Le QR code et le fichier agenda contiennent l’horaire sans nom ni motif. Terminer un passage ne déclenche aucun paiement ni envoi.

Ouvrir la [palette de la séance](https://super-orto-production.up.railway.app/demo?module=couleurs) dans la démo. Faire tourner l’arcade, séparer les éléments et toucher un numéro pour voir sa teinte. Pour essayer à deux écrans, ouvrir [Familles → Couleurs](https://super-orto-production.up.railway.app/app/familles?vue=couleurs), puis « Préparer les couleurs ». Sélectionner une séance libre, proposer l’atelier à la famille et créer un lien privé. Scanner le QR sur un téléphone, fermer le QR au cabinet et confirmer le participant. Une fois la proposition déposée, actualiser l’agenda sur le téléphone. Composer et transmettre une palette. Le praticien peut la relire au fauteuil. [Le guide](docs/COUVERTURE.md#choisir-les-couleurs-au-fauteuil-ou-à-la-maison) explique les limites de partage.

Pour tester une migration avec des dossiers fictifs, [examiner trois pièces dans la démo](https://super-orto-production.up.railway.app/demo?module=reprise). Dans son propre cabinet d’essai, ouvrir [Reprise → Documents](https://super-orto-production.up.railway.app/app/reprise?vue=files) en tant que responsable. Choisir « Importer les documents » puis « Essayer avec 3 documents ». Faire pivoter le modèle STL de la première ligne et vérifier le récapitulatif par patient. Les fichiers restent sur l’appareil jusqu’à confirmation. Le [mode d’emploi](docs/COUVERTURE.md#répéter-une-migration) précise les formats, les limites et le contenu du ZIP.

Pour essayer les commandes du cabinet, choisir une visite de quatre gestes [à l’accueil](https://super-orto-production.up.railway.app/demo?visite=accueil), [au fauteuil](https://super-orto-production.up.railway.app/demo?visite=soins) ou [avant de partir](https://super-orto-production.up.railway.app/demo?visite=gestion). Un repère peut guider chaque geste. Le récapitulatif permet de reprendre les étapes passées.

Pour montrer le site en quelques secondes, la [bande-annonce 3D](https://super-orto-production.up.railway.app/bande-annonce) se joue sans compte. Télécharger les 16 secondes en [paysage](https://super-orto-production.up.railway.app/super-orto-3d.mp4) ou en [portrait](https://super-orto-production.up.railway.app/super-orto-3d-vertical.mp4). Les deux cadrages ont les mêmes six chapitres et une musique originale.

Pour explorer les écrans, la [visite commentée](https://super-orto-production.up.railway.app/fonctionnalites), le [film](https://super-orto-production.up.railway.app/film), l’[immersion 3D](https://super-orto-production.up.railway.app/immersion), l’[atelier des couleurs](https://super-orto-production.up.railway.app/couleurs) et la [consultation fictive](https://super-orto-production.up.railway.app/consultation) sont publics. La [présentation](https://super-orto-production.up.railway.app/presentation) de 31 scènes existe aussi en [un fichier HTML autonome](https://super-orto-production.up.railway.app/super-orto-presentation.html) d’environ 23 Mo avec le film, la maquette 3D, les écrans commentés, [le téléphone de la famille](https://super-orto-production.up.railway.app/presentation#telephone), [les cinq objets interactifs](https://super-orto-production.up.railway.app/presentation#galerie) et [le cristal en onze lamelles](https://super-orto-production.up.railway.app/presentation#cristal). Les liens vers l’application nécessitent une connexion.

Depuis le [téléphone de la famille](https://super-orto-production.up.railway.app/#famille), confirmer la venue de Jade, avancer au jour J puis signaler l’arrivée. Appeler Jade au fauteuil depuis la carte de réception. Choisir ensuite un horaire pour Zoé. Les deux exemples fonctionnent sans compte, sans réserver de rendez-vous dans le cabinet.

À deux, cliquer sur « Jouer à deux », scanner le code qui apparaît au dos du téléphone, puis choisir « Jouer la famille » sur le second appareil. L’ordinateur suit les réponses et peut appeler le numéro d’attente. Le [mode à deux appareils](docs/COUVERTURE.md#essayer-le-même-parcours-sur-deux-appareils) dure dix minutes.

## Développement

Pour reproduire le déploiement, prévoir Node.js 24, npm, Docker accessible et un navigateur Chromium pour les tests.

```sh
npm ci
npm run dev
```

Ouvrir [le site local](http://127.0.0.1:5179). Le script [dev.mjs](scripts/dev.mjs) lance Vite et l’API sur le port 3109. Sans `DATABASE_URL`, il initialise PostgreSQL 18 sur l’interface locale, avec le conteneur `super-orto-dev-db` et le volume persistant `super-orto-dev`. Les arrêts du serveur conservent les dossiers. Pour arrêter la base locale, utiliser `docker stop super-orto-dev-db`.

Un fichier `.env` local facultatif peut pointer vers une base de développement dédiée. En son absence, le secret de développement change à chaque démarrage du script. Définir un secret local stable pour conserver les sessions et continuer à utiliser les codes à deux facteurs d’un compte de test. L’envoi de mails est facultatif pour le développement et l’essai.

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Connexion PostgreSQL de l’environnement. Le serveur applique ses migrations au démarrage. |
| `BETTER_AUTH_URL` | Origine publique exacte du site, en HTTPS en production. En local, le script utilise `http://127.0.0.1:5179`. |
| `BETTER_AUTH_SECRET` | Secret aléatoire privé et stable, d’au moins 32 caractères, différent pour chaque environnement. |
| `RESEND_API_KEY` et `MAIL_FROM` | Les deux activent les mails de confirmation, de récupération et d’invitation d’équipe. Choisir un expéditeur autorisé pour le domaine concerné. |
| `PORT` | Port d’écoute de l’API. Railway le fournit au service web. |

## Vérifications

Le projet utilise Chromium système s’il se trouve à `/usr/bin/chromium`. Sinon, installer le navigateur de Playwright avec `npx playwright install chromium`.

| Commande | Vérification |
| --- | --- |
| `npm run check` et `npm run check:tests` | Typage de l’application et des scénarios |
| `npm test` | Règles de gestion, conversions, géométrie et parcours purs |
| `npm run build` | Typage, compilation Vite, présentation hors connexion et dossier de démonstration |
| `npm run build:fiche` | Régénération locale de la fiche A4 avec Chromium, sans connexion au cabinet |
| `npm run test:e2e` | Parcours en navigateur sur le serveur de développement. Playwright le démarre au besoin. |
| `npm run test:release` | Construction de l’image Docker et parcours contre un PostgreSQL temporaire distinct. Les conteneurs de test sont retirés à la fin. |
| `npm run test:mail` | Vérification d’adresse, invitation et droits, réinitialisation et arrivée d’une famille. Les e-mails sont interceptés localement. Ces parcours sont ignorés par la suite ordinaire. |

Pour cibler un parcours, par exemple `npm run test:release -- tests/account.spec.ts tests/agenda.spec.ts`. Les scénarios créent puis suppriment leurs comptes de test. Réserver `BASE_URL` à un environnement de démonstration autorisé. Les vérifications d’accessibilité automatiques complètent les essais clavier et mobile.

Pour rejouer les essais sur plusieurs moteurs, installer les navigateurs de test avec `npx playwright install firefox webkit` sur un système compatible. Fixer la variable `SO_BROWSER` à `firefox`, `webkit` ou `chromium` (par défaut). Par exemple, `SO_BROWSER=webkit npm run test:release -- tests/account.spec.ts tests/touch.spec.ts tests/workshop.spec.ts`. Le test tactile utilise un écran émulé et des événements tactiles du navigateur. Il ne couvre pas le matériel d’un iPhone ou d’un appareil Android réel.

## Architecture et déploiement

- [Interface](src/main.tsx) en React, TypeScript, Vite et TanStack Query. Les vues lourdes, l’impression et les scènes 3D sont chargées à la demande.
- [Serveur](server/index.ts) Express, [authentification](server/auth.ts) Better Auth, PostgreSQL et [règles communes](shared) validées avec Zod. Les changements de l’équipe passent par les [notifications PostgreSQL et événements serveur](server/live.ts).
- [Migrations SQL](server/migrations) ordonnées et suivies par empreinte. Ajouter un nouveau fichier numéroté pour un changement de structure. Compléter la liste explicite des données exportables dans [archive.ts](server/archive.ts) si nécessaire.
- [Image Docker](Dockerfile) en deux étapes. Le processus Node sert l’API et les fichiers compilés. Sur Railway, le service web et PostgreSQL sont distincts. Vérifier `/api/health` et l’état du déploiement après une mise en ligne. Un changement de domaine demande aussi de mettre à jour le QR code de la [présentation autonome](scripts/portable.mjs).
- [Direction artistique, visuels et fabrication des scènes](docs/visuels.md). Les outils de rendu, le moteur 3D, la musique et les captures de démonstration sont documentés séparément des dépendances du déploiement.
