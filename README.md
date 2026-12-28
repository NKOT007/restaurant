# La Marmite

Application web installable pour un restaurant : menu, commande (livraison ou retrait), facture, message WhatsApp,
j'aime et commentaires, espace restaurant avec alertes.

- `public/` : interface (HTML, CSS, JavaScript) ; l'espace restaurant est sur `/admin`
- `api/`, `lib/` : serveur (Node.js, PostgreSQL)

Variables à définir : `DATABASE_URL` (PostgreSQL) et `ADMIN_PASSWORD` (mot de passe du premier accès).

Essai en local : `npm install && DATABASE_URL=... ADMIN_PASSWORD=... node server.js`
