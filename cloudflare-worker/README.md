# Cloudflare Worker — Sync & Licence payante

Ce dossier permet de déployer votre propre backend **Cloudflare Workers + D1** pour activer la **synchronisation multi-appareils** et la **gestion de licences payantes** (compatibles hors ligne via jeton HMAC signé avec période de grâce de 14 jours).

## Déploiement rapide

1. Installez Wrangler et connectez-vous :
   ```bash
   npm install -g wrangler
   wrangler login
   ```
2. Créez la base D1 et appliquez `schema.sql` :
   ```bash
   wrangler d1 create ecole-saint-esprit-db
   # Reportez database_id dans wrangler.toml puis décommentez [[d1_databases]]
   wrangler d1 execute ecole-saint-esprit-db --remote --file=schema.sql
   ```
3. Définissez le secret HMAC (ne le committez jamais) :
   ```bash
   wrangler secret put LICENSE_SECRET
   ```
4. Déployez :
   ```bash
   wrangler deploy
   ```
5. Ajoutez une première clé de licence de test :
   ```bash
   wrangler d1 execute ecole-saint-esprit-db --remote \
     --command="INSERT INTO licenses (id, license_key, email, plan, status) VALUES ('lic_1', 'ESE-PRO-2026-DEMO', 'vous@exemple.com', 'pro', 'active');"
   ```
6. Dans l’application : **Réglages → Synchronisation & licence → Cloudflare**, renseignez l’URL du Worker déployé et activez votre clé.
