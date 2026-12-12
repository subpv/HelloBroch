// Starten (im Repo-Ordner, nach `cd server && npm run build` und `cd app && npx vite build`):  node store/make-screenshots.mjs
//
// Erzeugt die Bilder für den BrochStore (store/screenshots/01.png …) im Handy-Format (Pixel 7) und store/icon.png.
// Startet dafür einen Test-Server mit erfundenen Beispieldaten (eigener Datenordner, Claude im Testmodus,
// nachgebaute Sport-App) und räumt danach alles wieder weg. Echte Daten werden nie angefasst.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'store', 'screenshots');
const SERVER = path.join(ROOT, 'server', 'dist', 'server.mjs');
const WEB = path.join(ROOT, 'app', 'dist');
const PORT = 8123;
const H = `http://127.0.0.1:${PORT}`;
const MAX_BYTES = 1_000_000;

for (const [f, how] of [[SERVER, 'cd server && npm run build'], [path.join(WEB, 'index.html'), 'cd app && npx vite build']]) {
  if (!fs.existsSync(f)) { console.error(`Fehlt: ${f}\nErst bauen: ${how}`); process.exit(1); }
}

const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- nachgebaute Sport-App (Schnittstelle docs/SPORT-SCHNITTSTELLE.md): Lauf Di/Do, Kraft Mo/Fr ----
const SPORT_KEY = 'shb_beispiel000000000000000';
const sport = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname !== '/api/link/hellobroch' || req.headers.authorization !== 'Bearer ' + SPORT_KEY) { res.writeHead(404); return res.end('{}'); }
  const from = u.searchParams.get('from'), to = u.searchParams.get('to'), today = iso(new Date());
  const days = [];
  for (let d = new Date(from + 'T12:00:00'); iso(d) <= to; d.setDate(d.getDate() + 1)) {
    const ds = iso(d), wd = d.getDay();
    const act = wd === 2 || wd === 4 ? { sport: 'run', title: 'Lauf', minutes: 45, kcal: 520 }
      : wd === 1 || wd === 5 ? { sport: 'gym', title: 'Krafttraining', minutes: 60, kcal: 310 } : null;
    const past = ds < today;
    days.push({ date: ds, burned_kcal: past && act ? act.kcal : 0, planned_kcal: !past && act ? act.kcal : 0,
      activities: past && act ? [{ ...act, kcal_source: 'device' }] : [],
      planned: !past && act ? [{ sport: act.sport, title: act.title, minutes: act.minutes, kcal_est: act.kcal }] : [] });
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ version: 1, generated_at: new Date().toISOString(),
    athlete: { name: 'Tim', sex: 'male', age: 38, height_cm: 181, weight_kg: 80, bmr_kcal: 1790, bmr_source: 'scan', goal: 'hold', sports: ['run', 'gym'] }, days }));
});
await new Promise((r) => sport.listen(0, '127.0.0.1', r));
const SPORT_URL = `http://127.0.0.1:${sport.address().port}`;

// ---- Test-Server mit eigenem, leerem Datenordner ----
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-store-'));
const server = spawn(process.execPath, [SERVER], {
  env: { ...process.env, HB_CLAUDE: 'mock', HB_DATA_DIR: dataDir, HB_WEB_DIR: WEB, PORT: String(PORT), TZ: 'Europe/Berlin', CLAUDE_CODE_OAUTH_TOKEN: '' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const cleanup = () => { server.kill(); sport.close(); fs.rmSync(dataDir, { recursive: true, force: true }); };
process.on('exit', cleanup);

for (let i = 0; ; i++) {
  try { if ((await fetch(H + '/api/health')).ok) break; } catch { /* startet noch */ }
  if (i > 50) throw new Error('Test-Server startet nicht');
  await sleep(200);
}

const api = async (method, p, body, token) => {
  const r = await fetch(H + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${method} ${p}: ${j.error}`);
  return j;
};
const waitJob = async (job, t) => {
  while (job.status === 'running') { await sleep(300); job = await api('GET', '/api/ai/jobs/' + job.id, null, t); }
  if (job.status === 'error') throw new Error(job.error);
  return job.result;
};

// ---- Beispieldaten: erfundene Familie Tim, Sara, Emma (8) ----
const { token } = await api('POST', '/api/auth/setup', { username: 'tim', password: 'beispiel123', displayName: 'Tim' });
await api('POST', '/api/examples', null, token);
await api('POST', '/api/users', { displayName: 'Sara', username: 'sara', password: 'beispiel123' }, token);
await api('POST', '/api/persons', { name: 'Emma', portion: 0.5, allergies: 'Nüsse', dislikes: 'Pilze', birthYear: new Date().getFullYear() - 8, sex: 'w' }, token);
const ps = await api('GET', '/api/persons', null, token);
const T = ps.find((p) => p.name === 'Tim'), S = ps.find((p) => p.name === 'Sara'), E = ps.find((p) => p.name === 'Emma');
await api('PUT', `/api/persons/${T.id}`, { ...T, dislikes: 'Rosenkohl' }, token);
await api('PUT', `/api/persons/${S.id}`, { ...S, birthYear: new Date().getFullYear() - 35, sex: 'w', heightCm: 168, weightKg: 62, activity: 'mittel' }, token);
await api('PUT', `/api/persons/${T.id}/sport`, { url: SPORT_URL, key: SPORT_KEY }, token);
await waitJob(await api('POST', '/api/ai/nutrition', {}, token), token);

const rs = await api('GET', '/api/recipes', null, token);
const by = (s) => rs.find((r) => r.title.includes(s));
for (const [s, t, sa, e] of [['Spaghetti', 1, 1, 1], ['Pfannkuchen', 1, 1, 1], ['Curry', 1, 0, -1], ['Ofengemüse', 0, 1, 0], ['Linsen', 0, 1, -1], ['Kartoffel', 1, 1, 0]]) {
  for (const [pid, v] of [[T.id, t], [S.id, sa], [E.id, e]]) await api('POST', `/api/recipes/${by(s).id}/rating`, { personId: pid, value: v }, token);
}
// Die Bilder zeigen immer eine frische Woche: „heute“ ist im Browser der nächste Montag, 8:30 Uhr
const now = new Date(); const mon = new Date(now); mon.setHours(8, 30, 0, 0); mon.setDate(now.getDate() + ((8 - now.getDay()) % 7));
const day = (n) => { const x = new Date(mon); x.setDate(mon.getDate() + n); return iso(x); };
const plan = [
  [0, 'abend', 'Spaghetti'], [1, 'abend', 'Kartoffel'], [2, 'mittag', 'Linsen'], [2, 'abend', 'Curry', { eaters: [T.id, S.id], guests: 2, note: 'Jana und Ben kommen' }],
  [3, 'abend', 'Ofengemüse'], [4, 'abend', 'Pfannkuchen'], [5, 'abend', 'Spaghetti'], [6, 'mittag', 'Kartoffel'],
];
for (const [d, slot, s, extra] of plan) await api('POST', '/api/meals', { date: day(d), slot, recipeId: by(s).id, ...extra }, token);
await api('POST', '/api/shopping/extras', { name: 'Kaffee' }, token);
const shop = await api('GET', `/api/shopping?from=${day(0)}&to=${day(6)}`, null, token);
for (const l of shop.lines.filter((x) => !x.pantry).slice(0, 3)) await api('POST', '/api/shopping/check', { from: day(0), to: day(6), key: l.key, checked: true }, token);

// ---- Bilder ----
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/^\d+\.(png|webp)$/.test(f)) fs.rmSync(path.join(OUT, f));

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], colorScheme: 'light', locale: 'de-DE', timezoneId: 'Europe/Berlin' });
const page = await ctx.newPage();
await page.clock.setFixedTime(mon);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(H + '/');
await page.evaluate((t) => { localStorage.setItem('hb.session', JSON.stringify({ serverUrl: location.origin, token: t })); localStorage.setItem('hb.theme', 'light'); }, token);

let n = 0;
async function shot() {
  await page.evaluate(() => document.fonts.ready);
  await sleep(400);
  const file = path.join(OUT, `${String(++n).padStart(2, '0')}.png`);
  await page.screenshot({ path: file, animations: 'disabled' });
  if (fs.statSync(file).size > MAX_BYTES) { // zu groß: als WebP speichern (mit dem Browser umgewandelt)
    const b64 = fs.readFileSync(file).toString('base64');
    const webp = await page.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 0.9).split(',')[1];
    }, 'data:image/png;base64,' + b64);
    fs.rmSync(file); fs.writeFileSync(file.replace(/\.png$/, '.webp'), Buffer.from(webp, 'base64'));
  }
  console.log('Bild', n);
}
async function open(route) {
  await page.goto(H + '/#' + route); await page.reload(); await page.waitForLoadState('networkidle'); await sleep(600);
}

// 1. Wochenplan: was es diese Woche gibt, wer wie viel braucht
await open('/woche'); await shot();
// 2. Rezepte: die Kochbox-Übersicht mit Familien-Bewertungen
await open('/rezepte'); await shot();
// 3. Ein Rezept: Portionen passend für jede Person, Zutaten
await open(`/rezept/${by('Spaghetti').id}`); await shot();
// 4. Einkaufsliste: nach Abteilungen sortiert, einiges schon abgehakt
await open('/einkauf'); await shot();
// 5. Claude schlägt die nächste (noch leere) Woche vor
await open('/woche');
await page.locator('.page-head button').last().click(); await sleep(500);
await page.click('button:has-text("Mit Claude planen")'); await sleep(300);
await page.click('.sheet .chip:has-text("Unter der Woche schnell")');
await page.click('.sheet button:has-text("Vorschlag holen")');
await page.waitForSelector('.suggest', { timeout: 20000 }); await sleep(300); await shot();
await page.keyboard.press('Escape');
// 6. Ein Essen planen: wer isst mit, Gäste, Portionen
await open('/woche');
await page.locator('.meal:has-text("Curry")').click(); await sleep(500); await shot();

// Icon: das echte App-Logo (app/public/favicon.svg) so, wie Android es zeigt:
// Hintergrund #12161D (ic_launcher_background), Logo 75 % groß in der Mitte (wie ic_launcher_foreground im sichtbaren Bereich)
const svg = fs.readFileSync(path.join(ROOT, 'app', 'public', 'favicon.svg'), 'utf8').replace('<svg ', '<svg width="384" height="384" ');
const ip = await browser.newPage({ viewport: { width: 512, height: 512 } });
await ip.setContent(`<html><body style="margin:0"><div style="width:512px;height:512px;display:grid;place-items:center;background:#12161D">${svg}</div></body></html>`);
await ip.screenshot({ path: path.join(ROOT, 'store', 'icon.png') });
console.log('Icon');

await browser.close();
if (errors.length) { console.error('Fehler in der App:\n' + errors.join('\n')); process.exitCode = 1; }
console.log(`Fertig: ${n} Bilder in store/screenshots/`);
process.exit();
