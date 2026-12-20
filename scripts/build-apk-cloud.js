import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const APP_URL = process.env.VITE_APP_URL || process.env.APP_URL || 'https://ais-pre-li3yzstdorz6fimfusx5dg-494994307741.europe-west2.run.app';

async function generateCloudAPK() {
  console.log(`[Cloud APK] Requesting APK generation from PWABuilder for ${APP_URL}...`);

  const payload = {
    manifestUrl: `${APP_URL}/manifest.webmanifest`,
    swUrl: `${APP_URL}/sw.js`,
    name: 'École du Saint-Esprit',
    shortName: 'Saint-Esprit',
    packageId: 'com.ecoledusaintesprit.app',
    iconUrl: `${APP_URL}/pwa-512x512.png`,
    splashColor: '#FBF9F5',
    themeColor: '#1E3A5F',
    navigationColor: '#FBF9F5',
    navigationDividerColor: '#E4DFD6',
    backgroundColor: '#FBF9F5',
    startUrl: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    sign: false,
  };

  try {
    const response = await fetch('https://pwabuilder-android-generator.azurewebsites.net/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/zip',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`PWABuilder API returned status ${response.status}: ${errText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    console.log('[Cloud APK] Received ZIP archive from PWABuilder. Extracting...');

    const zip = new JSZip();
    const unzipped = await zip.loadAsync(buffer);

    let foundApkBuffer = null;
    let foundApkName = '';

    for (const [filename, fileObj] of Object.entries(unzipped.files)) {
      if (filename.endsWith('.apk') && !fileObj.dir) {
        console.log(`[Cloud APK] Found APK inside ZIP: ${filename}`);
        foundApkBuffer = await fileObj.async('nodebuffer');
        foundApkName = path.basename(filename);
        break;
      }
    }

    if (!foundApkBuffer) {
      // Search inside any nested folders or check if source project was returned
      for (const [filename, fileObj] of Object.entries(unzipped.files)) {
        if (filename.includes('app') && filename.endsWith('.apk') && !fileObj.dir) {
          foundApkBuffer = await fileObj.async('nodebuffer');
          foundApkName = path.basename(filename);
          break;
        }
      }
    }

    const outputDir = path.resolve('dist');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    if (foundApkBuffer) {
      const outPath = path.join(outputDir, 'ecole-saint-esprit.apk');
      fs.writeFileSync(outPath, foundApkBuffer);
      console.log(`[Cloud APK] Success! Saved APK to ${outPath} (${foundApkBuffer.length} bytes)`);
    } else {
      // Save full zip as fallback
      const zipPath = path.join(outputDir, 'android-project.zip');
      fs.writeFileSync(zipPath, buffer);
      console.log(`[Cloud APK] No direct APK found in zip, saved full project zip to ${zipPath}`);
    }
  } catch (err) {
    console.error('[Cloud APK] Error generating cloud APK:', err);
    process.exit(1);
  }
}

generateCloudAPK();
