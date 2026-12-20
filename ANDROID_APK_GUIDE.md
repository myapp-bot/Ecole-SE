# Guide de compilation APK (GitHub Actions & Local)

L'application intègre désormais un **workflow GitHub Actions** automatisé (`.github/workflows/build-apk.yml`) qui compile l'application Web (PWA) et génère l'APK Android (TWA via Bubblewrap) à chaque poussée sur le dépôt ou sur demande manuelle.

---

## 🚀 Méthode 1 : Compilation automatique via GitHub Actions (Recommandée)

1. Poussez votre code sur votre dépôt GitHub.
2. Rendez-vous dans l'onglet **Actions** de votre dépôt GitHub.
3. Sélectionnez le workflow **"Build Android APK (TWA)"**.
4. Cliquez sur **Run workflow** (ou poussez un commit).
5. Une fois la compilation terminée (environ 2 à 3 minutes), téléchargez l'artefact **`ecole-saint-esprit-apk`** directement depuis la page de l'action GitHub pour récupérer votre fichier `.apk`.

---

## 🛠️ Méthode 2 : Compilation locale avec Bubblewrap CLI

Si vous préférez compiler sur votre machine :

1. Installez **Node.js 18+**, **Java JDK 17** et le **SDK Android**.
2. À la racine du projet, lancez :
   ```bash
   npm install
   npm run build
   npx @bubblewrap/cli init --manifest=./twa-manifest.json --directory=./android
   npx @bubblewrap/cli build --directory=./android
   ```
3. L'APK généré se trouvera dans le dossier `./android`.

---

## ⚡ Méthode 3 : PWABuilder (Sans ligne de commande)

1. Ouvrez [https://www.pwabuilder.com](https://www.pwabuilder.com).
2. Entrez l'URL HTTPS de votre application déployée.
3. Cliquez sur **Generate Package** pour télécharger instantanément votre APK et AAB prêts pour le Play Store.
