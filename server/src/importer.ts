// Rezept-Import per Link: liest die maschinenlesbaren Rezeptdaten (schema.org/Recipe als JSON-LD),
// die fast alle Rezeptseiten (Chefkoch, Lecker, Kitchen Stories, eat smarter, Blogs mit WordPress-Plugins …) mitliefern.
import { parseIngredient, type Ingredient } from '../../app/src/shared/units.ts';

export interface RecipeDraft {
  title: string;
  description: string;
  servings: number;
  prep_min: number | null;
  total_min: number | null;
  kcal: number | null;
  tags: string[];
  ingredients: Ingredient[];
  steps: string[];
  imageUrl: string | null;
  source_url: string;
}

export class ImportError extends Error {}

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 HelloBroch-Rezeptimport';

export async function fetchText(url: string): Promise<string> {
  let u: URL;
  try { u = new URL(url); } catch { throw new ImportError('Das ist kein gültiger Link.'); }
  if (!/^https?:$/.test(u.protocol)) throw new ImportError('Nur http- und https-Links gehen.');
  let res: Response;
  try {
    res = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'de-DE,de;q=0.9' }, signal: AbortSignal.timeout(15000), redirect: 'follow' });
  } catch { throw new ImportError('Die Seite war nicht erreichbar.'); }
  if (!res.ok) throw new ImportError(`Die Seite antwortete mit Fehler ${res.status}.`);
  const text = await res.text();
  return text.length > 5_000_000 ? text.slice(0, 5_000_000) : text;
}

export async function importRecipe(url: string): Promise<RecipeDraft> {
  return parseRecipeHtml(await fetchText(url), url);
}

export function parseRecipeHtml(html: string, url: string): RecipeDraft {
  const recipe = findRecipe(html);
  if (!recipe) throw new ImportError('Auf dieser Seite wurde kein Rezept gefunden. Du kannst es von Hand anlegen.');
  const str = (v: any): string => (typeof v === 'string' ? decode(v).trim() : Array.isArray(v) ? str(v[0]) : v && typeof v === 'object' && 'name' in v ? str(v.name) : '');
  const ingredients = (Array.isArray(recipe.recipeIngredient) ? recipe.recipeIngredient : Array.isArray(recipe.ingredients) ? recipe.ingredients : [])
    .map((l: any) => str(l)).filter(Boolean).map(parseIngredient);
  const tags = [...new Set([...list(recipe.recipeCategory), ...list(recipe.recipeCuisine), ...list(recipe.keywords)].map((t) => decode(t).trim()).filter((t) => t && t.length < 30))].slice(0, 6);
  const total = minutes(recipe.totalTime);
  const prep = minutes(recipe.prepTime);
  const cook = minutes(recipe.cookTime);
  return {
    title: str(recipe.name) || 'Neues Rezept',
    description: stripTags(str(recipe.description)).slice(0, 600),
    servings: servings(recipe.recipeYield),
    prep_min: prep,
    total_min: total ?? (prep !== null || cook !== null ? (prep ?? 0) + (cook ?? 0) : null),
    kcal: kcal(recipe.nutrition?.calories),
    tags,
    ingredients,
    steps: steps(recipe.recipeInstructions),
    imageUrl: image(recipe.image, url),
    source_url: url,
  };
}

function findRecipe(html: string): any | null {
  const re = /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    let data: any;
    try { data = JSON.parse(m[1].trim()); } catch {
      try { data = JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; }
    }
    const r = walk(data);
    if (r) return r;
  }
  return null;
}

function walk(node: any, depth = 0): any | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (Array.isArray(node)) { for (const n of node) { const r = walk(n, depth + 1); if (r) return r; } return null; }
  const t = node['@type'];
  if (t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))) return node;
  for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const r = walk(node[k], depth + 1);
    if (r) return r;
  }
  return null;
}

const list = (v: any): string[] => (Array.isArray(v) ? v.flatMap(list) : typeof v === 'string' ? v.split(',') : []);

function minutes(v: any): number | null {
  if (typeof v !== 'string') return null;
  const m = v.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  const n = (+(m[1] ?? 0)) * 1440 + (+(m[2] ?? 0)) * 60 + +(m[3] ?? 0);
  return n > 0 ? n : null;
}

function servings(v: any): number {
  const vals = Array.isArray(v) ? v : [v];
  for (const x of vals) {
    const n = typeof x === 'number' ? x : parseFloat(String(x ?? '').replace(',', '.').match(/\d+(?:\.\d+)?/)?.[0] ?? '');
    if (n > 0 && n < 100) return n;
  }
  return 4;
}

function kcal(v: any): number | null {
  const n = parseFloat(String(v ?? '').replace(',', '.').match(/\d+(?:\.\d+)?/)?.[0] ?? '');
  return n > 0 && n < 10000 ? Math.round(n) : null;
}

function steps(v: any): string[] {
  const out: string[] = [];
  const add = (x: any) => {
    if (!x) return;
    if (typeof x === 'string') { for (const s of stripTags(decode(x)).split(/\n+/)) if (s.trim()) out.push(s.trim()); return; }
    if (Array.isArray(x)) { x.forEach(add); return; }
    if (x['@type'] === 'HowToSection' || x.itemListElement) { add(x.itemListElement); return; }
    add(x.text ?? x.name);
  };
  add(v);
  return out;
}

function image(v: any, base: string): string | null {
  const pick = (x: any): string | null => (typeof x === 'string' ? x : Array.isArray(x) ? (x.length ? pick(x[x.length > 1 ? 0 : 0]) : null) : x && typeof x === 'object' ? pick(x.url ?? x.contentUrl ?? x['@id']) : null);
  const s = pick(v);
  if (!s) return null;
  try { return new URL(s, base).href; } catch { return null; }
}

const stripTags = (s: string) => s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').trim();

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', frac12: '½', frac14: '¼', frac34: '¾', ndash: '–', mdash: '—', deg: '°', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bdquo: '„' };
export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (all, e: string) => {
    if (e[0] === '#') { const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : all; }
    return ENT[e] ?? all;
  });
}

/** Lädt ein Bild herunter (max. 8 MB). */
export async function downloadImage(url: string): Promise<{ data: Buffer; ext: string } | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > 8 * 1024 * 1024) return null;
    return { data, ext: imageExt(type) };
  } catch { return null; }
}

export const imageExt = (type: string) => (type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('gif') ? 'gif' : 'jpg');
