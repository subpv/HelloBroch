// Starten (im Repo-Ordner):  node app/scripts/make-icons.mjs
//
// Macht aus dem echten Logo (app/public/favicon.svg) die PNG-Icons für Home-Bildschirm und Store:
// immer auf dem dunklen App-Hintergrund #12161D (ohne Transparenz, wie das Android-Icon).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const logo = fs.readFileSync(path.join(ROOT, 'app', 'public', 'favicon.svg'), 'utf8');
const BG = '#12161D';

// [Datei, Größe in px, Anteil des Logos]
const jobs = [
  ['app/public/icons/icon-192.png', 192, 0.75],
  ['app/public/icons/icon-512.png', 512, 0.75],
  ['app/public/icons/icon-maskable-512.png', 512, 0.6], // Android schneidet runde/eckige Formen aus: mehr Rand
  ['app/public/icons/apple-touch-icon.png', 180, 0.78], // iPhone rundet nur die Ecken ab
  ['store/icon.png', 512, 0.75], // BrochStore: so groß wie das Logo im Android-Icon
];

const browser = await chromium.launch();
for (const [file, size, share] of jobs) {
  const s = Math.round(size * share);
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<html><body style="margin:0"><div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:${BG}">${logo.replace('<svg ', `<svg width="${s}" height="${s}" `)}</div></body></html>`);
  fs.mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
  await page.screenshot({ path: path.join(ROOT, file) });
  await page.close();
  console.log(file);
}
await browser.close();
