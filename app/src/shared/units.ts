// Deutsche Mengeneinheiten, Zutaten-Parser und Zusammenfassen für die Einkaufsliste.
// Wird von App und Server gemeinsam benutzt (der Server bündelt diese Datei mit esbuild).

export type Dim = 'mass' | 'vol' | 'count';

interface UnitDef { key: string; one: string; many: string; dim: Dim; factor: number; aliases: string[] }

// factor = Menge in Grundeinheit (g bzw. ml). Zähl-Einheiten haben factor 1 und werden nur mit sich selbst addiert.
const DEFS: UnitDef[] = [
  { key: 'g', one: 'g', many: 'g', dim: 'mass', factor: 1, aliases: ['g', 'gr', 'gr.', 'gramm'] },
  { key: 'kg', one: 'kg', many: 'kg', dim: 'mass', factor: 1000, aliases: ['kg', 'kilo', 'kilogramm'] },
  { key: 'mg', one: 'mg', many: 'mg', dim: 'mass', factor: 0.001, aliases: ['mg', 'milligramm'] },
  { key: 'Pfd.', one: 'Pfd.', many: 'Pfd.', dim: 'mass', factor: 500, aliases: ['pfd', 'pfd.', 'pfund'] },
  { key: 'ml', one: 'ml', many: 'ml', dim: 'vol', factor: 1, aliases: ['ml', 'milliliter'] },
  { key: 'cl', one: 'cl', many: 'cl', dim: 'vol', factor: 10, aliases: ['cl', 'zentiliter'] },
  { key: 'dl', one: 'dl', many: 'dl', dim: 'vol', factor: 100, aliases: ['dl', 'deziliter'] },
  { key: 'l', one: 'l', many: 'l', dim: 'vol', factor: 1000, aliases: ['l', 'ltr', 'ltr.', 'liter'] },
  { key: 'EL', one: 'EL', many: 'EL', dim: 'vol', factor: 15, aliases: ['el', 'el.', 'essl', 'essl.', 'eßl.', 'esslöffel', 'eßlöffel', 'essloeffel', 'löffel'] },
  { key: 'TL', one: 'TL', many: 'TL', dim: 'vol', factor: 5, aliases: ['tl', 'tl.', 'teel', 'teel.', 'teelöffel', 'teeloeffel'] },
  { key: 'Stück', one: 'Stück', many: 'Stück', dim: 'count', factor: 1, aliases: ['stück', 'stueck', 'stk', 'stk.', 'st.', 'st'] },
  { key: 'Prise', one: 'Prise', many: 'Prisen', dim: 'count', factor: 1, aliases: ['prise', 'prisen', 'pr.'] },
  { key: 'Msp.', one: 'Msp.', many: 'Msp.', dim: 'count', factor: 1, aliases: ['msp', 'msp.', 'messerspitze', 'messerspitzen'] },
  { key: 'Zehe', one: 'Zehe', many: 'Zehen', dim: 'count', factor: 1, aliases: ['zehe', 'zehen'] },
  { key: 'Bund', one: 'Bund', many: 'Bund', dim: 'count', factor: 1, aliases: ['bund', 'bd.', 'bd', 'bunde'] },
  { key: 'Dose', one: 'Dose', many: 'Dosen', dim: 'count', factor: 1, aliases: ['dose', 'dosen', 'ds.', 'ds'] },
  { key: 'Packung', one: 'Packung', many: 'Packungen', dim: 'count', factor: 1, aliases: ['packung', 'packungen', 'pck', 'pck.', 'pkg', 'pkg.', 'pack', 'päckchen', 'pk.', 'pkt', 'pkt.'] },
  { key: 'Becher', one: 'Becher', many: 'Becher', dim: 'count', factor: 1, aliases: ['becher'] },
  { key: 'Glas', one: 'Glas', many: 'Gläser', dim: 'count', factor: 1, aliases: ['glas', 'gläser', 'glaeser'] },
  { key: 'Scheibe', one: 'Scheibe', many: 'Scheiben', dim: 'count', factor: 1, aliases: ['scheibe', 'scheiben', 'scheibchen'] },
  { key: 'Zweig', one: 'Zweig', many: 'Zweige', dim: 'count', factor: 1, aliases: ['zweig', 'zweige', 'zweiglein'] },
  { key: 'Blatt', one: 'Blatt', many: 'Blätter', dim: 'count', factor: 1, aliases: ['blatt', 'blätter', 'blaetter'] },
  { key: 'Kopf', one: 'Kopf', many: 'Köpfe', dim: 'count', factor: 1, aliases: ['kopf', 'köpfe'] },
  { key: 'Stange', one: 'Stange', many: 'Stangen', dim: 'count', factor: 1, aliases: ['stange', 'stangen', 'stängel'] },
  { key: 'Knolle', one: 'Knolle', many: 'Knollen', dim: 'count', factor: 1, aliases: ['knolle', 'knollen'] },
  { key: 'Handvoll', one: 'Handvoll', many: 'Handvoll', dim: 'count', factor: 1, aliases: ['handvoll', 'hand voll'] },
  { key: 'Tasse', one: 'Tasse', many: 'Tassen', dim: 'count', factor: 1, aliases: ['tasse', 'tassen'] },
  { key: 'Tüte', one: 'Tüte', many: 'Tüten', dim: 'count', factor: 1, aliases: ['tüte', 'tüten', 'beutel'] },
  { key: 'Würfel', one: 'Würfel', many: 'Würfel', dim: 'count', factor: 1, aliases: ['würfel'] },
  { key: 'Spritzer', one: 'Spritzer', many: 'Spritzer', dim: 'count', factor: 1, aliases: ['spritzer'] },
  { key: 'Schuss', one: 'Schuss', many: 'Schuss', dim: 'count', factor: 1, aliases: ['schuss', 'schuß'] },
  { key: 'Flasche', one: 'Flasche', many: 'Flaschen', dim: 'count', factor: 1, aliases: ['flasche', 'flaschen', 'fl.'] },
  { key: 'Rolle', one: 'Rolle', many: 'Rollen', dim: 'count', factor: 1, aliases: ['rolle', 'rollen'] },
  { key: 'Kugel', one: 'Kugel', many: 'Kugeln', dim: 'count', factor: 1, aliases: ['kugel', 'kugeln'] },
  { key: 'Netz', one: 'Netz', many: 'Netze', dim: 'count', factor: 1, aliases: ['netz', 'netze'] },
  { key: 'Schale', one: 'Schale', many: 'Schalen', dim: 'count', factor: 1, aliases: ['schale', 'schalen'] },
];

const BY_ALIAS = new Map<string, UnitDef>();
for (const d of DEFS) for (const a of d.aliases) BY_ALIAS.set(a, d);
const BY_KEY = new Map(DEFS.map((d) => [d.key, d]));

/** Einheiten für Auswahllisten im Editor */
export const UNIT_KEYS = DEFS.map((d) => d.key);

export function unitDef(key: string): UnitDef | undefined { return BY_KEY.get(key); }

/** "Zehe(n)", "Dose/n", "EL." → kanonischer Schlüssel ("Zehe", "Dose", "EL") oder null */
export function normUnit(raw: string): string | null {
  const s = raw.toLowerCase().trim().replace(/\((n|s|e|en)\)$/, '').replace(/\/(n|s|e|en)$/, '');
  const d = BY_ALIAS.get(s) ?? BY_ALIAS.get(s.replace(/\.$/, '')) ?? BY_ALIAS.get(s + '.');
  return d ? d.key : null;
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅕': 0.2 };
const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔⅛⅕])?|[½¼¾⅓⅔⅛⅕])`;
const AMOUNT_RE = new RegExp(String.raw`^(${NUM})(?:\s*(?:-|–|bis)\s*(${NUM}))?`);

function num(s: string): number {
  s = s.trim();
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[1] + +m[2] / +m[3];
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return +m[1] / +m[2];
  m = s.match(/^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔⅛⅕])?$/);
  if (m) return (m[1] ? parseFloat(m[1].replace(',', '.')) : 0) + (m[2] ? FRACTIONS[m[2]] : 0);
  return NaN;
}

export interface Ingredient { amount: number | null; unit: string; name: string; note: string }

const SOME = /^(etwas|einige|evtl\.?|eventuell|n\.\s?b\.|nach belieben|nach bedarf|ein wenig|wenig|reichlich)\b\s*/i;

/** "1 ½ EL Olivenöl, kaltgepresst" → { amount: 1.5, unit: 'EL', name: 'Olivenöl', note: 'kaltgepresst' } */
export function parseIngredient(line: string): Ingredient {
  let s = line.replace(/\s+/g, ' ').replace(/^[-•*·]\s*/, '').trim();
  let amount: number | null = null;
  let unit = '';
  let note = '';
  const m = s.match(AMOUNT_RE);
  if (m) {
    const a = num(m[1]);
    const b = m[2] ? num(m[2]) : NaN;
    amount = Number.isFinite(b) ? Math.max(a, b) : a; // bei "2-3" lieber genug kaufen
    if (!Number.isFinite(amount)) amount = null;
    s = s.slice(m[0].length).trim();
  }
  // Einheit: erstes Wort, auch direkt an der Zahl ("200g")
  const u = s.match(/^([A-Za-zÄÖÜäöüß]+\.?(?:\((?:n|s|e|en)\)|\/(?:n|s|e|en))?)(?:\s+|$)/);
  if (u) {
    const k = normUnit(u[1]);
    // "l" oder "g" nur als Einheit, wenn eine Menge davor steht ("L-Ei" bleibt Name)
    if (k && (amount !== null || DEFS.find((d) => d.key === k)!.dim === 'count')) { unit = k; s = s.slice(u[0].length).trim(); }
  }
  if (amount === null) {
    const sm = s.match(SOME);
    if (sm) { note = sm[0].trim(); s = s.slice(sm[0].length).trim(); }
  }
  // Hinweise in Klammern oder nach Komma abtrennen
  const paren = s.match(/\s*\(([^)]*)\)\s*/);
  if (paren && paren.index! > 0) { note = [note, paren[1].trim()].filter(Boolean).join(', '); s = (s.slice(0, paren.index) + ' ' + s.slice(paren.index! + paren[0].length)).trim(); }
  const comma = s.indexOf(',');
  if (comma > 0) { note = [note, s.slice(comma + 1).trim()].filter(Boolean).join(', '); s = s.slice(0, comma).trim(); }
  if (amount !== null && !unit) unit = '';
  return { amount, unit, name: s, note };
}

const UNI: [number, string][] = [[0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];

/** Deutsche Schreibweise: 1,5 → "1½", 0,25 → "¼", 12.5 g → "13" (je nach Einheit) */
export function fmtAmount(n: number, unit = ''): string {
  const d = BY_KEY.get(unit);
  if (unit === 'l' || unit === 'kg') return deNum(Math.round(n * 100) / 100);
  if (d?.dim === 'mass' || unit === 'ml') {
    if (n >= 100) return String(Math.round(n / 5) * 5);
    if (n >= 10) return String(Math.round(n));
    return deNum(Math.round(n * 10) / 10);
  }
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  if (frac < 0.06 && whole > 0) return String(whole);
  if (frac > 0.94) return String(whole + 1);
  if (whole < 20) {
    let best = UNI[0];
    for (const f of UNI) if (Math.abs(f[0] - frac) < Math.abs(best[0] - frac)) best = f;
    if (Math.abs(best[0] - frac) < 0.07) return (whole ? String(whole) : '') + best[1];
    // sonst auf Viertel runden: 0,9 TL → 1 TL, 1,6 EL → 1½ EL
    return fmtAmount(Math.max(0.25, Math.round(n * 4) / 4), unit);
  }
  return deNum(Math.round(n * 10) / 10);
}
const deNum = (n: number) => String(n).replace('.', ',');

export function unitLabel(unit: string, amount: number | null): string {
  const d = BY_KEY.get(unit);
  if (!d) return unit;
  return amount !== null && amount > 1 ? d.many : d.one;
}

/** "1½ EL Olivenöl (kaltgepresst)" */
export function fmtIngredient(i: Ingredient, scale = 1): string {
  const a = i.amount !== null ? i.amount * scale : null;
  const parts = [a !== null ? fmtAmount(a, i.unit) : '', i.unit ? unitLabel(i.unit, a) : '', i.name].filter(Boolean);
  return parts.join(' ') + (i.note ? ` (${i.note})` : '');
}

/** Schlüssel zum Zusammenfassen: Kleinschreibung, einfache Mehrzahl → Einzahl */
export function nameKey(name: string): string {
  let s = name.toLowerCase().replace(/\(.*?\)/g, '').replace(/\b(frische?n?|getrocknete?n?|große?n?|kleine?n?|mittelgroße?n?|reife?n?|gehackte?n?|tk|tiefgekühlte?n?)\b/g, '').replace(/\s+/g, ' ').trim();
  const special: Record<string, string> = { eier: 'ei', 'eier größe m': 'ei', zehen: 'zehe' };
  if (special[s]) return special[s];
  const words = s.split(' ');
  const last = words[words.length - 1];
  if (/(el|er|e)n$/.test(last) && last.length > 4) words[words.length - 1] = last.slice(0, -1);
  return words.join(' ');
}

const NO_ROUND = new Set(['Prise', 'Msp.', 'Spritzer', 'Schuss', 'Handvoll', 'Blatt', 'Zweig', 'Scheibe']);

export interface ListLine {
  key: string;
  name: string;          // Anzeigename (erste gefundene Schreibweise)
  parts: { amount: number | null; unit: string }[];
  text: string;          // "450 g" / "4 EL + 1 Prise" / "" (ohne Menge)
  sources: string[];     // Rezepte, aus denen die Zutat kommt
}

/** Fasst Zutaten zusammen: Gewichte in g/kg, Flüssigkeiten in ml/l (Löffel bleiben Löffel, solange nichts in ml dabei ist). */
export function mergeIngredients(items: { ing: Ingredient; scale: number; source: string }[]): ListLine[] {
  const groups = new Map<string, { name: string; items: typeof items }>();
  for (const it of items) {
    const k = nameKey(it.ing.name);
    if (!k) continue;
    const g = groups.get(k) ?? { name: it.ing.name, items: [] };
    g.items.push(it);
    groups.set(k, g);
  }
  const out: ListLine[] = [];
  for (const [key, g] of groups) {
    let mass = 0, vol = 0, spoonOnly = true, hasMass = false, hasVol = false, none = false;
    const counts = new Map<string, number>();
    for (const { ing, scale } of g.items) {
      if (ing.amount === null) { none = true; continue; }
      const a = ing.amount * scale;
      const d = BY_KEY.get(ing.unit);
      if (!d) counts.set(ing.unit, (counts.get(ing.unit) ?? 0) + a);
      else if (d.dim === 'mass') { mass += a * d.factor; hasMass = true; }
      else if (d.dim === 'vol') { vol += a * d.factor; hasVol = true; if (d.key !== 'EL' && d.key !== 'TL') spoonOnly = false; }
      else counts.set(d.key, (counts.get(d.key) ?? 0) + a);
    }
    const parts: ListLine['parts'] = [];
    if (hasMass) parts.push(mass >= 1000 ? { amount: mass / 1000, unit: 'kg' } : { amount: mass, unit: 'g' });
    if (hasVol) {
      if (spoonOnly) parts.push(vol >= 15 ? { amount: vol / 15, unit: 'EL' } : { amount: vol / 5, unit: 'TL' });
      else parts.push(vol >= 1000 ? { amount: vol / 1000, unit: 'l' } : { amount: vol, unit: 'ml' });
    }
    // Einkaufsliste: Stück, Dosen, Bund … ganz kaufen (Prisen und Spritzer bleiben, wie sie sind)
    for (const [u, a] of counts) parts.push({ amount: u === '' || !NO_ROUND.has(u) ? Math.max(1, Math.ceil(a - 0.05)) : a, unit: u });
    if (!parts.length && none) parts.push({ amount: null, unit: '' });
    const text = parts.filter((p) => p.amount !== null).map((p) => [fmtAmount(p.amount!, p.unit), p.unit ? unitLabel(p.unit, p.amount) : ''].filter(Boolean).join(' ')).join(' + ');
    out.push({ key, name: g.name, parts, text, sources: [...new Set(g.items.map((i) => i.source))] });
  }
  return out;
}
