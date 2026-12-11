// HelloBroch-Server: ein Node-Prozess, eine SQLite-Datei, liefert API, Weboberfläche und Android-Updates aus.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, all, get, run, IMG_DIR } from './db.ts';
import { importRecipe, downloadImage, imageExt, ImportError } from './importer.ts';
import { EXAMPLES } from './examples.ts';
import { parseIngredient, mergeIngredients, nameKey, type Ingredient } from '../../app/src/shared/units.ts';
import { guessCategory, CATEGORIES } from '../../app/src/shared/categories.ts';

const PORT = Number(process.env.PORT ?? 8080);
const WEB_DIR = path.resolve(process.env.HB_WEB_DIR ?? '../app/dist');
const APK_DIR = path.resolve(process.env.HB_APK_DIR ?? './apk');
const VERSION = process.env.APP_VERSION || '0.0.0-dev';

// ---------- kleine Helfer ----------
type Req = http.IncomingMessage;
type Res = http.ServerResponse;
interface User { id: number; username: string; is_admin: number; person_id: number | null }

class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const bad = (msg: string) => new HttpError(400, msg);

function json(res: Res, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}

async function readBody(req: Req, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw new HttpError(413, 'Zu groß');
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}
async function readJson(req: Req): Promise<any> {
  const b = await readBody(req, 2 * 1024 * 1024);
  if (!b.length) return {};
  try { return JSON.parse(b.toString('utf8')); } catch { throw bad('Ungültige Daten'); }
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const numOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const parseJson = <T>(s: string, fallback: T): T => { try { return JSON.parse(s) as T; } catch { return fallback; } };

// ---------- Konten ----------
function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: crypto.scryptSync(pw, salt, 32).toString('hex') };
}
function checkPassword(pw: string, salt: string, hash: string) {
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), crypto.scryptSync(pw, salt, 32));
}
const tokenHash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const COLORS = ['#e8833a', '#3a9be8', '#5bb974', '#c25bd6', '#e85a5a', '#d6b13a', '#3ac2b8', '#8a7ce8'];

function createUser(username: string, password: string, isAdmin: boolean, displayName?: string): number {
  if (!/^[\p{L}\d._-]{2,32}$/u.test(username)) throw bad('Benutzername: 2–32 Zeichen, ohne Leerzeichen.');
  if (password.length < 6) throw bad('Das Passwort braucht mindestens 6 Zeichen.');
  if (get('SELECT id FROM users WHERE username = ?', username)) throw bad('Diesen Benutzernamen gibt es schon.');
  const { salt, hash } = hashPassword(password);
  const id = Number(run('INSERT INTO users(username, salt, hash, is_admin, created_at) VALUES (?,?,?,?,?)', username, salt, hash, isAdmin ? 1 : 0, Date.now()).lastInsertRowid);
  run('INSERT INTO persons(name, user_id, color, created_at) VALUES (?,?,?,?)', displayName || username, id, freeColor(), Date.now());
  return id;
}

/** Erste Farbe, die noch keine Person hat (damit man alle auseinanderhalten kann) */
function freeColor() {
  const used = new Set(all<{ color: string }>('SELECT color FROM persons').map((p) => p.color));
  return COLORS.find((c) => !used.has(c)) ?? COLORS[used.size % COLORS.length];
}

function newSession(userId: number, device: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  run('INSERT INTO sessions(token_hash, user_id, device, created_at, seen_at) VALUES (?,?,?,?,?)', tokenHash(token), userId, device.slice(0, 80), Date.now(), Date.now());
  return token;
}

function auth(req: Req): User {
  const h = req.headers.authorization ?? '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!t) throw new HttpError(401, 'Bitte anmelden');
  const th = tokenHash(t);
  const u = get<User>(`SELECT u.id, u.username, u.is_admin, p.id person_id FROM sessions s JOIN users u ON u.id = s.user_id
    LEFT JOIN persons p ON p.user_id = u.id WHERE s.token_hash = ?`, th);
  if (!u) throw new HttpError(401, 'Sitzung abgelaufen, bitte neu anmelden');
  run('UPDATE sessions SET seen_at = ? WHERE token_hash = ?', Date.now(), th);
  return u;
}
const admin = (u: User) => { if (!u.is_admin) throw new HttpError(403, 'Nur für Admins'); };

// Anmelde-Versuche begrenzen (pro IP 10 Fehlversuche in 15 Minuten)
const fails = new Map<string, number[]>();
function limitLogin(ip: string) {
  const now = Date.now();
  const list = (fails.get(ip) ?? []).filter((t) => now - t < 15 * 60_000);
  fails.set(ip, list);
  if (list.length >= 10) throw new HttpError(429, 'Zu viele Versuche. Bitte in 15 Minuten nochmal.');
}

// Erstes Admin-Konto aus HB_USERS="name:passwort" (optional; sonst legt man es beim ersten Öffnen an)
for (const pair of (process.env.HB_USERS ?? '').split(';').filter(Boolean)) {
  const i = pair.indexOf(':');
  const [name, pw] = [pair.slice(0, i).trim(), pair.slice(i + 1)];
  if (name && pw && !get('SELECT id FROM users WHERE username = ?', name)) createUser(name, pw, true);
}

// ---------- Personen ----------
const personOut = (p: any) => ({
  id: p.id, name: p.name, userId: p.user_id, username: p.username ?? null, color: p.color, portion: p.portion, active: !!p.active,
  allergies: p.allergies, dislikes: p.dislikes, diet: p.diet, birthYear: p.birth_year, sex: p.sex, weightKg: p.weight_kg, heightCm: p.height_cm,
});
const persons = () => all('SELECT p.*, u.username FROM persons p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.user_id IS NULL, p.id').map(personOut);

function savePerson(id: number | null, b: any) {
  const name = str(b.name, 40);
  if (!name) throw bad('Bitte einen Namen eingeben.');
  const portion = Math.min(3, Math.max(0.25, Number(b.portion) || 1));
  const vals = [name, /^#[0-9a-f]{6}$/i.test(b.color ?? '') ? b.color : freeColor(), portion, b.active === false ? 0 : 1, str(b.allergies, 300), str(b.dislikes, 300), str(b.diet, 60),
    numOrNull(b.birthYear), str(b.sex, 10) || null, numOrNull(b.weightKg), numOrNull(b.heightCm)];
  if (id === null) return Number(run(`INSERT INTO persons(name, color, portion, active, allergies, dislikes, diet, birth_year, sex, weight_kg, height_cm, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, ...vals, Date.now()).lastInsertRowid);
  run(`UPDATE persons SET name=?, color=?, portion=?, active=?, allergies=?, dislikes=?, diet=?, birth_year=?, sex=?, weight_kg=?, height_cm=? WHERE id=?`, ...vals, id);
  return id;
}

// ---------- Rezepte ----------
const imageUrl = (f: string | null) => (f ? `/images/${f}` : null);

function ratingsFor(ids: number[]) {
  const map = new Map<number, { personId: number; value: number; comment: string }[]>();
  if (!ids.length) return map;
  for (const r of all(`SELECT recipe_id, person_id, value, comment FROM ratings WHERE recipe_id IN (${ids.map(() => '?').join(',')})`, ...ids)) {
    const l = map.get(r.recipe_id) ?? [];
    l.push({ personId: r.person_id, value: r.value, comment: r.comment });
    map.set(r.recipe_id, l);
  }
  return map;
}

function recipeSummary(r: any, ratings: Map<number, any[]>, lastCooked: Map<number, string>) {
  return {
    id: r.id, title: r.title, servings: r.servings, totalMin: r.total_min, kcal: r.kcal, tags: parseJson<string[]>(r.tags, []),
    image: imageUrl(r.image), ratings: ratings.get(r.id) ?? [], lastCooked: lastCooked.get(r.id) ?? null, updatedAt: r.updated_at,
    ing: parseJson<Ingredient[]>(r.ingredients ?? '[]', []).map((i) => i.name.toLowerCase()), // für Allergie-Hinweise
  };
}

function recipeFull(r: any) {
  return {
    ...recipeSummary(r, ratingsFor([r.id]), new Map()),
    description: r.description, prepMin: r.prep_min, ingredients: parseJson<Ingredient[]>(r.ingredients, []), steps: parseJson<string[]>(r.steps, []),
    sourceUrl: r.source_url, createdAt: r.created_at,
    lastCooked: get<{ d: string }>(`SELECT MAX(date) d FROM meals WHERE recipe_id = ? AND date <= date('now','localtime')`, r.id)?.d ?? null,
  };
}

function cleanIngredients(v: unknown): Ingredient[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 80).map((i: any) => (typeof i === 'string' ? parseIngredient(i) : {
    amount: numOrNull(i?.amount), unit: str(i?.unit, 20), name: str(i?.name, 120), note: str(i?.note, 120),
  })).filter((i) => i.name);
}

async function saveImageFromUrl(url: string): Promise<string | null> {
  const img = await downloadImage(url);
  if (!img) return null;
  const f = `${crypto.randomBytes(12).toString('hex')}.${img.ext}`;
  fs.writeFileSync(path.join(IMG_DIR, f), img.data);
  return f;
}
function removeImage(f: string | null) { if (f) fs.rm(path.join(IMG_DIR, path.basename(f)), () => {}); }

async function saveRecipe(id: number | null, b: any, user: User) {
  const title = str(b.title, 120);
  if (!title) throw bad('Bitte einen Titel eingeben.');
  const servings = Math.min(50, Math.max(1, Number(b.servings) || 4));
  const tags = Array.isArray(b.tags) ? [...new Set(b.tags.map((t: unknown) => str(t, 30)).filter(Boolean))].slice(0, 10) : [];
  const steps = Array.isArray(b.steps) ? b.steps.map((s: unknown) => str(s, 2000)).filter(Boolean).slice(0, 60) : [];
  const vals = [title, str(b.description, 2000), servings, numOrNull(b.prepMin), numOrNull(b.totalMin), numOrNull(b.kcal), JSON.stringify(tags),
    JSON.stringify(cleanIngredients(b.ingredients)), JSON.stringify(steps), str(b.sourceUrl, 500) || null];
  const now = Date.now();
  if (id === null) {
    id = Number(run(`INSERT INTO recipes(title, description, servings, prep_min, total_min, kcal, tags, ingredients, steps, source_url, created_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, ...vals, user.id, now, now).lastInsertRowid);
  } else {
    if (!get('SELECT id FROM recipes WHERE id = ?', id)) throw new HttpError(404, 'Rezept nicht gefunden');
    run(`UPDATE recipes SET title=?, description=?, servings=?, prep_min=?, total_min=?, kcal=?, tags=?, ingredients=?, steps=?, source_url=?, updated_at=? WHERE id=?`, ...vals, now, id);
  }
  if (typeof b.imageUrl === 'string' && /^https?:\/\//.test(b.imageUrl)) {
    const f = await saveImageFromUrl(b.imageUrl);
    if (f) { removeImage(get<{ image: string }>('SELECT image FROM recipes WHERE id = ?', id)?.image ?? null); run('UPDATE recipes SET image = ? WHERE id = ?', f, id); }
  }
  return id;
}

function loadExamples(user: User) {
  let added = 0;
  for (const e of EXAMPLES) {
    if (get('SELECT id FROM recipes WHERE title = ?', e.title)) continue;
    const now = Date.now();
    run(`INSERT INTO recipes(title, description, servings, prep_min, total_min, kcal, tags, ingredients, steps, created_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, e.title, e.description, e.servings, e.prep_min, e.total_min, e.kcal, JSON.stringify(e.tags),
      JSON.stringify(e.ingredients.map(parseIngredient)), JSON.stringify(e.steps), user.id, now, now);
    added++;
  }
  return added;
}

// ---------- Wochenplan ----------
const SLOTS = ['frueh', 'mittag', 'abend'];
function mealOut(m: any) {
  return { id: m.id, date: m.date, slot: m.slot, recipeId: m.recipe_id, title: m.recipe_title ?? m.title, freeTitle: m.title, image: imageUrl(m.image ?? null),
    eaters: parseJson<number[]>(m.eaters, []), guests: m.guests, servings: m.servings, note: m.note, recipeServings: m.recipe_servings ?? null };
}
const mealsBetween = (from: string, to: string) => all(`SELECT m.*, r.title recipe_title, r.image, r.servings recipe_servings FROM meals m
  LEFT JOIN recipes r ON r.id = m.recipe_id WHERE m.date BETWEEN ? AND ? ORDER BY m.date, CASE m.slot WHEN 'frueh' THEN 0 WHEN 'mittag' THEN 1 ELSE 2 END, m.id`, from, to);

function saveMeal(id: number | null, b: any) {
  const date = b.date;
  if (!isDate(date)) throw bad('Datum fehlt');
  const slot = SLOTS.includes(b.slot) ? b.slot : 'abend';
  const recipeId = numOrNull(b.recipeId);
  if (recipeId !== null && !get('SELECT id FROM recipes WHERE id = ?', recipeId)) throw bad('Rezept nicht gefunden');
  const title = str(b.title, 80);
  if (recipeId === null && !title) throw bad('Rezept oder Titel fehlt');
  const ids = new Set(all<{ id: number }>('SELECT id FROM persons').map((p) => p.id));
  const eaters = Array.isArray(b.eaters) ? [...new Set(b.eaters.map(Number))].filter((i) => ids.has(i as number)) : all<{ id: number }>('SELECT id FROM persons WHERE active = 1').map((p) => p.id);
  const guests = Math.min(50, Math.max(0, Math.round(Number(b.guests) || 0)));
  const servings = numOrNull(b.servings);
  const vals = [date, slot, recipeId, title, JSON.stringify(eaters), guests, servings && servings > 0 ? servings : null, str(b.note, 300)];
  if (id === null) return Number(run('INSERT INTO meals(date, slot, recipe_id, title, eaters, guests, servings, note, created_at) VALUES (?,?,?,?,?,?,?,?,?)', ...vals, Date.now()).lastInsertRowid);
  run('UPDATE meals SET date=?, slot=?, recipe_id=?, title=?, eaters=?, guests=?, servings=?, note=? WHERE id=?', ...vals, id);
  return id;
}

/** Portionen einer Mahlzeit: feste Zahl, sonst Summe der Portionsgrößen der Mitesser + Gäste */
function mealServings(m: any, portions: Map<number, number>) {
  if (m.servings) return m.servings;
  return parseJson<number[]>(m.eaters, []).reduce((s, id) => s + (portions.get(id) ?? 1), 0) + m.guests;
}

// ---------- Einkaufsliste ----------
function shoppingList(from: string, to: string) {
  const portions = new Map(all<{ id: number; portion: number }>('SELECT id, portion FROM persons').map((p) => [p.id, p.portion]));
  const items: { ing: Ingredient; scale: number; source: string }[] = [];
  const meals = mealsBetween(from, to).filter((m) => m.recipe_id);
  const recipeCache = new Map<number, any>();
  for (const m of meals) {
    const r = recipeCache.get(m.recipe_id) ?? get('SELECT id, title, servings, ingredients FROM recipes WHERE id = ?', m.recipe_id);
    recipeCache.set(m.recipe_id, r);
    const scale = mealServings(m, portions) / (r.servings || 4);
    if (scale <= 0) continue;
    for (const ing of parseJson<Ingredient[]>(r.ingredients, [])) items.push({ ing, scale, source: r.title });
  }
  const rangeKey = `${from}_${to}`;
  const checked = new Set(all<{ item_key: string }>('SELECT item_key FROM shop_checks WHERE range_key = ?', rangeKey).map((r) => r.item_key));
  const pantry = new Set(all<{ key: string }>('SELECT key FROM pantry').map((r) => r.key));
  const overrides = new Map(all<{ key: string; category: string }>('SELECT key, category FROM category_overrides').map((r) => [r.key, r.category]));
  const lines = mergeIngredients(items).map((l) => ({
    key: l.key, name: l.name, amount: l.text, sources: l.sources,
    category: overrides.get(l.key) ?? (l.parts.some((x) => x.unit === 'Dose' || x.unit === 'Glas') ? 'Konserven & Gläser' : guessCategory(l.name)), checked: checked.has(l.key), pantry: pantry.has(l.key),
  }));
  lines.sort((a, b) => CATEGORIES.indexOf(a.category as any) - CATEGORIES.indexOf(b.category as any) || a.name.localeCompare(b.name, 'de'));
  const extras = all('SELECT id, name, checked FROM shop_extras ORDER BY checked, id').map((e) => ({ id: e.id, name: e.name, checked: !!e.checked }));
  return { from, to, meals: meals.length, lines, extras };
}

// ---------- Router ----------
type Handler = (ctx: { req: Req; res: Res; url: URL; params: string[]; user: () => User }) => Promise<unknown> | unknown;
const routes: [string, RegExp, Handler][] = [];
const route = (method: string, pattern: string, h: Handler) =>
  routes.push([method, new RegExp('^' + pattern.replace(/:\w+/g, '([^/]+)') + '$'), h]);

route('GET', '/api/health', () => ({ ok: true, version: VERSION }));

route('GET', '/api/auth/status', () => ({ setup: !get('SELECT id FROM users LIMIT 1'), version: VERSION }));

route('POST', '/api/auth/setup', async ({ req }) => {
  const b = await readJson(req);
  if (get('SELECT id FROM users LIMIT 1')) throw new HttpError(403, 'Es gibt schon ein Konto. Bitte anmelden.');
  const id = createUser(str(b.username, 32), String(b.password ?? ''), true, str(b.displayName, 40));
  return { token: newSession(id, str(b.device, 80) || 'Gerät') };
});

route('POST', '/api/auth/login', async ({ req }) => {
  const ip = req.socket.remoteAddress ?? '';
  limitLogin(ip);
  const b = await readJson(req);
  const u = get<{ id: number; salt: string; hash: string }>('SELECT id, salt, hash FROM users WHERE username = ?', str(b.username, 32));
  if (!u || !checkPassword(String(b.password ?? ''), u.salt, u.hash)) {
    fails.get(ip)!.push(Date.now());
    throw new HttpError(401, 'Benutzername oder Passwort falsch');
  }
  return { token: newSession(u.id, str(b.device, 80) || 'Gerät') };
});

route('POST', '/api/auth/logout', ({ req, user }) => {
  user();
  run('DELETE FROM sessions WHERE token_hash = ?', tokenHash((req.headers.authorization ?? '').slice(7)));
  return { ok: true };
});

route('GET', '/api/me', ({ user }) => {
  const u = user();
  return { id: u.id, username: u.username, isAdmin: !!u.is_admin, personId: u.person_id, version: VERSION };
});

route('POST', '/api/me/password', async ({ req, user }) => {
  const u = user();
  const b = await readJson(req);
  const row = get<{ salt: string; hash: string }>('SELECT salt, hash FROM users WHERE id = ?', u.id)!;
  if (!checkPassword(String(b.old ?? ''), row.salt, row.hash)) throw bad('Das alte Passwort stimmt nicht.');
  if (String(b.new ?? '').length < 6) throw bad('Das neue Passwort braucht mindestens 6 Zeichen.');
  const { salt, hash } = hashPassword(String(b.new));
  run('UPDATE users SET salt = ?, hash = ? WHERE id = ?', salt, hash, u.id);
  return { ok: true };
});

route('GET', '/api/users', ({ user }) => {
  admin(user());
  return all('SELECT u.id, u.username, u.is_admin, p.name FROM users u LEFT JOIN persons p ON p.user_id = u.id ORDER BY u.id')
    .map((u) => ({ id: u.id, username: u.username, isAdmin: !!u.is_admin, name: u.name }));
});
route('POST', '/api/users', async ({ req, user }) => {
  admin(user());
  const b = await readJson(req);
  const id = createUser(str(b.username, 32), String(b.password ?? ''), !!b.isAdmin, str(b.displayName, 40));
  return { id };
});
route('POST', '/api/users/:id/password', async ({ req, user, params }) => {
  admin(user());
  const b = await readJson(req);
  if (String(b.password ?? '').length < 6) throw bad('Das Passwort braucht mindestens 6 Zeichen.');
  const { salt, hash } = hashPassword(String(b.password));
  run('UPDATE users SET salt = ?, hash = ? WHERE id = ?', salt, hash, Number(params[0]));
  run('DELETE FROM sessions WHERE user_id = ?', Number(params[0]));
  return { ok: true };
});
route('DELETE', '/api/users/:id', ({ user, params }) => {
  const u = user();
  admin(u);
  if (Number(params[0]) === u.id) throw bad('Du kannst dein eigenes Konto nicht löschen.');
  run('DELETE FROM users WHERE id = ?', Number(params[0])); // die Person bleibt (ohne Login), samt Bewertungen
  return { ok: true };
});

route('GET', '/api/persons', ({ user }) => { user(); return persons(); });
route('POST', '/api/persons', async ({ req, user }) => { user(); return { id: savePerson(null, await readJson(req)) }; });
route('PUT', '/api/persons/:id', async ({ req, user, params }) => {
  user();
  if (!get('SELECT id FROM persons WHERE id = ?', Number(params[0]))) throw new HttpError(404, 'Person nicht gefunden');
  return { id: savePerson(Number(params[0]), await readJson(req)) };
});
route('DELETE', '/api/persons/:id', ({ user, params }) => {
  user();
  const p = get<{ user_id: number | null }>('SELECT user_id FROM persons WHERE id = ?', Number(params[0]));
  if (p?.user_id) throw bad('Diese Person hat ein Konto. Lösche zuerst das Konto.');
  run('DELETE FROM persons WHERE id = ?', Number(params[0]));
  return { ok: true };
});

route('GET', '/api/recipes', ({ user }) => {
  user();
  const rows = all('SELECT id, title, servings, total_min, kcal, tags, image, ingredients, updated_at FROM recipes ORDER BY title COLLATE NOCASE');
  const lastCooked = new Map(all<{ recipe_id: number; d: string }>(`SELECT recipe_id, MAX(date) d FROM meals WHERE recipe_id IS NOT NULL AND date <= date('now','localtime') GROUP BY recipe_id`).map((r) => [r.recipe_id, r.d]));
  const ratings = ratingsFor(rows.map((r) => r.id));
  return rows.map((r) => recipeSummary(r, ratings, lastCooked));
});
route('GET', '/api/recipes/:id', ({ user, params }) => {
  user();
  const r = get('SELECT * FROM recipes WHERE id = ?', Number(params[0]));
  if (!r) throw new HttpError(404, 'Rezept nicht gefunden');
  return recipeFull(r);
});
route('POST', '/api/recipes', async ({ req, user }) => {
  const u = user();
  const id = await saveRecipe(null, await readJson(req), u);
  return recipeFull(get('SELECT * FROM recipes WHERE id = ?', id));
});
route('PUT', '/api/recipes/:id', async ({ req, user, params }) => {
  const u = user();
  const id = await saveRecipe(Number(params[0]), await readJson(req), u);
  return recipeFull(get('SELECT * FROM recipes WHERE id = ?', id));
});
route('DELETE', '/api/recipes/:id', ({ user, params }) => {
  user();
  const r = get<{ image: string | null }>('SELECT image FROM recipes WHERE id = ?', Number(params[0]));
  if (r) { removeImage(r.image); run('DELETE FROM recipes WHERE id = ?', Number(params[0])); }
  return { ok: true };
});
route('PUT', '/api/recipes/:id/image', async ({ req, user, params }) => {
  user();
  const id = Number(params[0]);
  const r = get<{ image: string | null }>('SELECT image FROM recipes WHERE id = ?', id);
  if (!r) throw new HttpError(404, 'Rezept nicht gefunden');
  const type = String(req.headers['content-type'] ?? '');
  if (!type.startsWith('image/')) throw bad('Bitte ein Bild hochladen.');
  const data = await readBody(req, 10 * 1024 * 1024);
  const f = `${crypto.randomBytes(12).toString('hex')}.${imageExt(type)}`;
  fs.writeFileSync(path.join(IMG_DIR, f), data);
  removeImage(r.image);
  run('UPDATE recipes SET image = ?, updated_at = ? WHERE id = ?', f, Date.now(), id);
  return { image: imageUrl(f) };
});
route('DELETE', '/api/recipes/:id/image', ({ user, params }) => {
  user();
  const r = get<{ image: string | null }>('SELECT image FROM recipes WHERE id = ?', Number(params[0]));
  if (r) { removeImage(r.image); run('UPDATE recipes SET image = NULL WHERE id = ?', Number(params[0])); }
  return { ok: true };
});
route('POST', '/api/recipes/:id/rating', async ({ req, user, params }) => {
  user();
  const b = await readJson(req);
  const rid = Number(params[0]), pid = Number(b.personId);
  if (!get('SELECT id FROM recipes WHERE id = ?', rid) || !get('SELECT id FROM persons WHERE id = ?', pid)) throw new HttpError(404, 'Nicht gefunden');
  if (b.value === null || b.value === undefined) run('DELETE FROM ratings WHERE recipe_id = ? AND person_id = ?', rid, pid);
  else {
    const v = Math.max(-1, Math.min(1, Math.round(Number(b.value))));
    run(`INSERT INTO ratings(recipe_id, person_id, value, comment, updated_at) VALUES (?,?,?,?,?)
      ON CONFLICT(recipe_id, person_id) DO UPDATE SET value = excluded.value, comment = excluded.comment, updated_at = excluded.updated_at`, rid, pid, v, str(b.comment, 300), Date.now());
  }
  return { ratings: ratingsFor([rid]).get(rid) ?? [] };
});
route('POST', '/api/recipes/import', async ({ req, user }) => {
  user();
  const b = await readJson(req);
  try { return await importRecipe(str(b.url, 1000)); } catch (e) {
    if (e instanceof ImportError) throw bad(e.message);
    throw e;
  }
});
route('POST', '/api/examples', ({ user }) => ({ added: loadExamples(user()) }));

route('GET', '/api/meals', ({ user, url }) => {
  user();
  const from = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (!isDate(from) || !isDate(to)) throw bad('from/to fehlen');
  return mealsBetween(from, to).map(mealOut);
});
route('POST', '/api/meals', async ({ req, user }) => {
  user();
  const id = saveMeal(null, await readJson(req));
  return mealOut(mealsBetween('0000-00-00', '9999-99-99').find((m) => m.id === id));
});
route('PUT', '/api/meals/:id', async ({ req, user, params }) => {
  user();
  const id = Number(params[0]);
  if (!get('SELECT id FROM meals WHERE id = ?', id)) throw new HttpError(404, 'Mahlzeit nicht gefunden');
  saveMeal(id, await readJson(req));
  const m = get('SELECT m.*, r.title recipe_title, r.image, r.servings recipe_servings FROM meals m LEFT JOIN recipes r ON r.id = m.recipe_id WHERE m.id = ?', id);
  return mealOut(m);
});
route('DELETE', '/api/meals/:id', ({ user, params }) => { user(); run('DELETE FROM meals WHERE id = ?', Number(params[0])); return { ok: true }; });

route('GET', '/api/shopping', ({ user, url }) => {
  user();
  const from = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (!isDate(from) || !isDate(to)) throw bad('from/to fehlen');
  return shoppingList(from, to);
});
route('POST', '/api/shopping/check', async ({ req, user }) => {
  user();
  const b = await readJson(req);
  if (!isDate(b.from) || !isDate(b.to)) throw bad('from/to fehlen');
  const rk = `${b.from}_${b.to}`, key = str(b.key, 200);
  if (b.checked) run('INSERT OR IGNORE INTO shop_checks(range_key, item_key) VALUES (?,?)', rk, key);
  else run('DELETE FROM shop_checks WHERE range_key = ? AND item_key = ?', rk, key);
  return { ok: true };
});
route('POST', '/api/shopping/category', async ({ req, user }) => {
  user();
  const b = await readJson(req);
  if (!CATEGORIES.includes(b.category)) throw bad('Unbekannte Abteilung');
  run('INSERT INTO category_overrides(key, category) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET category = excluded.category', str(b.key, 200), b.category);
  return { ok: true };
});
route('POST', '/api/shopping/extras', async ({ req, user }) => {
  user();
  const name = str((await readJson(req)).name, 120);
  if (!name) throw bad('Was soll auf die Liste?');
  return { id: Number(run('INSERT INTO shop_extras(name, created_at) VALUES (?,?)', name, Date.now()).lastInsertRowid) };
});
route('PUT', '/api/shopping/extras/:id', async ({ req, user, params }) => {
  user();
  run('UPDATE shop_extras SET checked = ? WHERE id = ?', (await readJson(req)).checked ? 1 : 0, Number(params[0]));
  return { ok: true };
});
route('DELETE', '/api/shopping/extras/:id', ({ user, params }) => { user(); run('DELETE FROM shop_extras WHERE id = ?', Number(params[0])); return { ok: true }; });
route('POST', '/api/shopping/extras/clear', ({ user }) => { user(); run('DELETE FROM shop_extras WHERE checked = 1'); return { ok: true }; });

route('GET', '/api/pantry', ({ user }) => { user(); return all('SELECT key, name FROM pantry ORDER BY name COLLATE NOCASE'); });
route('POST', '/api/pantry', async ({ req, user }) => {
  user();
  const name = str((await readJson(req)).name, 80);
  const key = nameKey(name);
  if (!key) throw bad('Name fehlt');
  run('INSERT OR REPLACE INTO pantry(key, name) VALUES (?,?)', key, name);
  return { key, name };
});
route('DELETE', '/api/pantry/:key', ({ user, params }) => { user(); run('DELETE FROM pantry WHERE key = ?', decodeURIComponent(params[0])); return { ok: true }; });

// ---------- Dateien ----------
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.apk': 'application/vnd.android.package-archive' };

function sendFile(req: Req, res: Res, file: string, cache: string) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { json(res, 404, { error: 'Nicht gefunden' }); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}

function staticFile(req: Req, res: Res, url: URL) {
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith('/images/')) return sendFile(req, res, path.join(IMG_DIR, path.basename(p)), 'public, max-age=31536000, immutable');
  // Android-Update: /app/latest.json und /app/hellobroch.apk (vom Release-Build ins Image gelegt)
  if (p === '/app/latest.json' || p === '/app/hellobroch.apk') {
    const f = path.join(APK_DIR, path.basename(p));
    if (p.endsWith('.json')) {
      try {
        const info = JSON.parse(fs.readFileSync(f, 'utf8'));
        return json(res, 200, { ...info, apk: `/app/hellobroch.apk?v=${encodeURIComponent(info.version)}` });
      } catch { return json(res, 404, { error: 'Kein Android-Update auf diesem Server' }); }
    }
    return sendFile(req, res, f, 'no-cache');
  }
  const file = path.join(WEB_DIR, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (file.startsWith(WEB_DIR) && fs.existsSync(file) && fs.statSync(file).isFile())
    return sendFile(req, res, file, p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  sendFile(req, res, path.join(WEB_DIR, 'index.html'), 'no-cache'); // App-Routen
}

// ---------- Server ----------
const server = http.createServer(async (req, res) => {
  // Die Android- und Desktop-App laufen auf einer anderen Herkunft: API für alle Herkünfte öffnen (Login per Token, keine Cookies).
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url ?? '/', 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) {
      for (const [method, re, h] of routes) {
        if (method !== req.method) continue;
        const m = url.pathname.match(re);
        if (!m) continue;
        let u: User | null = null;
        const out = await h({ req, res, url, params: m.slice(1), user: () => (u ??= auth(req)) });
        if (!res.headersSent) json(res, 200, out);
        return;
      }
      throw new HttpError(404, 'Unbekannte Adresse');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Nicht erlaubt');
    staticFile(req, res, url);
  } catch (e) {
    if (e instanceof HttpError) json(res, e.status, { error: e.message });
    else { console.error(e); if (!res.headersSent) json(res, 500, { error: 'Serverfehler' }); }
  }
});

if (process.env.HB_NO_LISTEN !== '1') {
  server.listen(PORT, () => console.log(`HelloBroch ${VERSION} läuft auf Port ${PORT} (Web: ${WEB_DIR})`));
  const stop = () => { server.close(); db.close(); process.exit(0); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
export { server };
