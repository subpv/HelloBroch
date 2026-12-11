// Was Claude in HelloBroch macht: Nährwerte von Rezepten schätzen und den Wochenplan vorschlagen.
// Wie viel jemand isst, rechnet der Server selbst aus (needs.ts), mit den Daten aus Sport.
import { all, get, run } from './db.ts';
import { askClaude, extractJson, MODE, setMock } from './claude.ts';
import { addDaysYmd, sportDays, todayYmd, type SportDay, type SportProfile } from './sport.ts';
import { ageOf, dayNeed, mealShare, portionFor, type Need, type PersonBody } from '../../app/src/shared/needs.ts';
import { dietGroups, findFoods, splitList } from '../../app/src/shared/dislikes.ts';
import type { Ingredient } from '../../app/src/shared/units.ts';

const pj = <T>(s: string | null | undefined, f: T): T => { try { return s ? (JSON.parse(s) as T) : f; } catch { return f; } };
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const wd = (d: string) => WD[new Date(d + 'T12:00:00').getDay()];
const SLOT_DE: Record<string, string> = { frueh: 'Frühstück', mittag: 'Mittagessen', abend: 'Abendessen' };

// ---------- Einstellungen ----------
export function setting(key: string, fallback: string) { return get<{ value: string }>('SELECT value FROM settings WHERE key = ?', key)?.value ?? fallback; }
export function setSetting(key: string, value: string) { run('INSERT INTO settings(key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value); }
export const autoPortions = () => setting('auto_portions', '1') === '1';

// ---------- Bedarf ----------
export function bodyOf(p: any): PersonBody {
  return { name: p.name, birthYear: p.birth_year, sex: p.sex, weightKg: p.weight_kg, heightCm: p.height_cm, activity: p.activity || null, goal: p.goal || null,
    portion: p.portion, sport: p.sport_key ? pj<SportProfile | null>(p.sport_profile, null) : null };
}

export interface NeedsTable { persons: Map<number, { body: PersonBody; portion: number; days: Map<string, Need | null>; sport: Map<string, SportDay> }> }

export function needsBetween(from: string, to: string): NeedsTable {
  const today = todayYmd();
  const persons = new Map<number, any>();
  for (const p of all('SELECT * FROM persons')) {
    const body = bodyOf(p);
    const sport = body.sport ? sportDays(p.id, from, to) : new Map<string, SportDay>();
    const days = new Map<string, Need | null>();
    for (let d = from; d <= to; d = addDaysYmd(d, 1)) days.set(d, dayNeed(body, d, today, sport.get(d)));
    persons.set(p.id, { body, portion: p.portion, days, sport });
  }
  return { persons };
}

/** Portion einer Person bei einer Mahlzeit: automatisch aus dem Bedarf, sonst die feste Portionsgröße */
export function portionOf(t: NeedsTable, personId: number, date: string, slot: string, recipeKcal: number | null, auto = autoPortions()) {
  const p = t.persons.get(personId);
  if (!p) return 1;
  return auto ? portionFor(p.days.get(date) ?? null, slot, recipeKcal, p.portion) : p.portion;
}

// ---------- Nährwerte schätzen ----------
const NUTRI_SYSTEM = `Du bist Ernährungsberater:in und schätzt Nährwerte von Rezepten aus der Zutatenliste (deutsche Lebensmittel, übliche Nährwerttabellen wie BLS).
Du antwortest nur mit JSON. Werte gelten pro Portion (Zutaten ÷ Portionenzahl). Öl, Butter, Sahne und Käse nicht vergessen; Salz, Gewürze und Wasser zählen nicht.`;

export function nutritionPrompt(rs: { id: number; title: string; servings: number; ingredients: Ingredient[] }[]) {
  const list = rs.map((r) => `### id ${r.id}: ${r.title} (${r.servings} Portionen)\n${r.ingredients.map((i) => `- ${i.amount ?? ''} ${i.unit ?? ''} ${i.name}${i.note ? ` (${i.note})` : ''}`.replace(/\s+/g, ' ').trim()).join('\n')}`).join('\n\n');
  return `Schätze die Nährwerte PRO PORTION für diese Rezepte. Antworte NUR mit diesem JSON (keine Erklärung, kein Codeblock):
{"recipes":[{"id":123,"kcal":650,"protein_g":32,"carbs_g":70,"fat_g":24,"fiber_g":8}]}

${list}`;
}

/** Rezepte ohne Nährwerte (oder die angegebenen) von Claude schätzen lassen. Liefert die Zahl der aktualisierten Rezepte. */
export async function estimateNutrition(ids?: number[]) {
  const rows = ids?.length
    ? all(`SELECT id, title, servings, ingredients, kcal, kcal_source FROM recipes WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids)
    : all("SELECT id, title, servings, ingredients, kcal, kcal_source FROM recipes WHERE nutrition IS NULL AND ingredients != '[]' ORDER BY updated_at DESC LIMIT 40");
  let done = 0;
  for (let i = 0; i < rows.length; i += 8) {
    const batch = rows.slice(i, i + 8).map((r) => ({ ...r, ingredients: pj<Ingredient[]>(r.ingredients, []) })).filter((r) => r.ingredients.length);
    if (!batch.length) continue;
    const out = extractJson(await askClaude(NUTRI_SYSTEM, nutritionPrompt(batch)));
    for (const x of Array.isArray(out.recipes) ? out.recipes : []) {
      const r = batch.find((b) => b.id === Number(x.id));
      const kcal = Math.round(Number(x.kcal));
      if (!r || !(kcal >= 30 && kcal <= 3000)) continue;
      const g = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 400 ? Math.round(Number(v)) : null);
      const nutrition = { kcal, protein: g(x.protein_g), carbs: g(x.carbs_g), fat: g(x.fat_g), fiber: g(x.fiber_g) };
      // Eine kcal-Angabe aus der Rezeptquelle oder von Hand bleibt; Claude ergänzt dann nur Eiweiß, Kohlenhydrate und Fett
      const keep = r.kcal && r.kcal_source !== 'claude';
      run('UPDATE recipes SET nutrition = ?, kcal = ?, kcal_source = ? WHERE id = ?', JSON.stringify(nutrition), keep ? r.kcal : kcal, keep ? (r.kcal_source || 'rezept') : 'claude', r.id);
      done++;
    }
  }
  return { updated: done, checked: rows.length };
}

// ---------- Wochenvorschlag ----------
const PLAN_SYSTEM = `Du planst das Essen einer Familie für die Woche, wie ein guter Kochbox-Dienst: abwechslungsreich, alltagstauglich, passend zu allen, die mitessen.
Du wählst NUR aus den gelisteten Rezepten (per id). Du antwortest nur mit JSON auf Deutsch.`;

export interface WeekRequest { from: string; to: string; slots: string[]; wish: string; replace?: boolean }
export interface Suggestion { date: string; slot: string; recipeId: number; title: string; reason: string; portions: Record<string, number>; kcal: number | null }

/** Rezepte, die für jemanden aus `ids` wegen Allergie oder Ernährung gar nicht gehen */
function hardConflict(ing: string[], title: string, ps: any[]) {
  return ps.filter((p) => findFoods(splitList(p.allergies), ing, title).length || findFoods(dietGroups(p.diet), ing, title).length).map((p) => p.name);
}

export function weekContext(req: WeekRequest) {
  const today = todayYmd();
  const people = all('SELECT * FROM persons ORDER BY id');
  const eaters = people.filter((p) => p.active);
  const t = needsBetween(req.from, req.to);
  const free: { date: string; slot: string }[] = [];
  const planned = all(`SELECT m.date, m.slot, COALESCE(r.title, m.title) title FROM meals m LEFT JOIN recipes r ON r.id = m.recipe_id WHERE m.date BETWEEN ? AND ? ORDER BY m.date`, req.from, req.to);
  for (let d = req.from; d <= req.to; d = addDaysYmd(d, 1)) {
    if (d < today) continue;
    for (const s of req.slots) if (req.replace || !planned.some((m) => m.date === d && m.slot === s)) free.push({ date: d, slot: s });
  }
  const recent = all(`SELECT m.date, COALESCE(r.title, m.title) title FROM meals m LEFT JOIN recipes r ON r.id = m.recipe_id WHERE m.date BETWEEN ? AND ? ORDER BY m.date`, addDaysYmd(req.from, -21), addDaysYmd(req.from, -1));
  const ratings = all('SELECT recipe_id, person_id, value FROM ratings');
  const lastCooked = new Map(all<{ recipe_id: number; d: string }>(`SELECT recipe_id, MAX(date) d FROM meals WHERE recipe_id IS NOT NULL GROUP BY recipe_id`).map((r) => [r.recipe_id, r.d]));
  const R = { 1: 'mag', 0: 'geht so', [-1]: 'mag NICHT' } as Record<number, string>;
  const recipes = all('SELECT id, title, tags, total_min, kcal, nutrition, ingredients FROM recipes ORDER BY title').map((r) => {
    const ing = pj<Ingredient[]>(r.ingredients, []).map((i) => i.name.toLowerCase());
    return { ...r, ing, blocked: hardConflict(ing, r.title, eaters), nutri: pj<any>(r.nutrition, null) };
  });
  const usable = recipes.filter((r) => !r.blocked.length);

  const personLines = eaters.map((p) => {
    const x = t.persons.get(p.id)!;
    const b = x.body;
    const facts = [
      ageOf(b) !== null ? `${ageOf(b)} Jahre` : null,
      p.diet ? `Ernährung: ${p.diet}` : null, p.allergies ? `ALLERGIE: ${p.allergies}` : null, p.dislikes ? `mag nicht: ${p.dislikes}` : null,
      (p.goal || b.sport?.goal) ? `Ziel: ${p.goal || b.sport?.goal}` : null, b.sport?.goalsText ? `Sportziel: ${b.sport.goalsText}` : null,
    ].filter(Boolean).join('; ');
    const days = free.map((f) => f.date).filter((d, i, a) => a.indexOf(d) === i).map((d) => {
      const n = x.days.get(d);
      const sd = x.sport.get(d);
      const train = [...(sd?.activities ?? []), ...(d >= today ? sd?.plannedList ?? [] : [])].map((a) => `${a.title || a.sport}${a.minutes ? ` ${a.minutes} min` : ''}`).join(', ');
      return `${wd(d)} ${d}: ${n ? `Bedarf ~${n.kcal} kcal${n.proteinG ? `, Eiweiß ~${n.proteinG} g` : ''}` : 'Bedarf unbekannt'}${train ? ` · Training: ${train}` : ''}`;
    });
    return `- ${p.name} (id ${p.id})${facts ? ` – ${facts}` : ''}\n  ${days.join('\n  ')}`;
  }).join('\n');

  const recipeLines = usable.map((r) => {
    const rt = ratings.filter((x) => x.recipe_id === r.id).map((x) => `${people.find((p) => p.id === x.person_id)?.name ?? '?'} ${R[x.value]}`).join(', ');
    const dis = eaters.filter((p) => findFoods(splitList(p.dislikes), r.ing, r.title).length).map((p) => p.name);
    const n = r.nutri;
    return `- id ${r.id}: ${r.title}${pj<string[]>(r.tags, []).length ? ` [${pj<string[]>(r.tags, []).join(', ')}]` : ''}` +
      `${r.total_min ? ` · ${r.total_min} min` : ''}${r.kcal ? ` · ${r.kcal} kcal` : ''}${n?.protein ? ` · ${n.protein} g Eiweiß` : ''}` +
      `${rt ? ` · Bewertung: ${rt}` : ''}${dis.length ? ` · mögen nicht: ${dis.join(', ')}` : ''}${lastCooked.get(r.id) ? ` · zuletzt ${lastCooked.get(r.id)}` : ''}`;
  }).join('\n');

  const prompt = `HEUTE: ${wd(today)} ${today}

ZU PLANEN (genau diese Termine, je ein Rezept):
${free.map((f) => `- ${wd(f.date)} ${f.date} ${SLOT_DE[f.slot]} (slot "${f.slot}")`).join('\n') || '- (nichts frei)'}

WER ISST MIT
${personLines || '- (niemand eingetragen)'}

SCHON GEPLANT IN DIESER ZEIT
${planned.map((m) => `- ${wd(m.date)} ${m.date} ${SLOT_DE[m.slot] ?? m.slot}: ${m.title}`).join('\n') || '- nichts'}

GEGESSEN IN DEN LETZTEN 3 WOCHEN
${recent.map((m) => `- ${m.date}: ${m.title}`).join('\n') || '- nichts eingetragen'}

REZEPTE (nur diese ids sind erlaubt; Rezepte mit Allergie- oder Ernährungsproblem sind schon aussortiert)
${recipeLines || '- keine'}

${req.wish ? `WUNSCH DER FAMILIE: ${req.wish}\n\n` : ''}REGELN
- Kein Rezept zweimal in diesem Plan, nichts aus den letzten 10 Tagen wiederholen, wenn es Alternativen gibt.
- Bevorzuge, was viele „mag“; vermeide „mag NICHT“ und „mögen nicht“, wenn möglich ganz.
- An Trainingstagen eher sättigende, eiweißreiche Gerichte; an Ruhetagen und bei Ziel „abnehmen“ leichtere. Die Portionsgrößen rechnet die App selbst.
- Unter der Woche schnelle Gerichte (bis ~35 min), am Wochenende darf es aufwendiger sein. Abwechslung bei Fleisch/Fisch/Vegetarisch, Nudeln/Reis/Kartoffeln.
- "reason": ein kurzer, freundlicher Satz für die Familie (max. 90 Zeichen), warum dieses Gericht an diesem Tag passt.

ANTWORT: nur dieses JSON, ohne Codeblock:
{"meals":[{"date":"YYYY-MM-DD","slot":"abend","recipe_id":123,"reason":"…"}],"summary":"ein bis zwei Sätze zur Woche"}`;
  return { prompt, free, usable, t };
}

export async function suggestWeek(req: WeekRequest) {
  const { prompt, free, usable, t } = weekContext(req);
  if (!free.length) return { meals: [] as Suggestion[], summary: 'In dieser Woche ist schon alles geplant.' };
  if (!usable.length) throw new Error('Es gibt noch keine Rezepte, die für alle passen.');
  const out = extractJson(await askClaude(PLAN_SYSTEM, prompt));
  const eaters = all<{ id: number }>('SELECT id FROM persons WHERE active = 1').map((p) => p.id);
  const used = new Set<number>();
  const meals: Suggestion[] = [];
  for (const m of Array.isArray(out.meals) ? out.meals : []) {
    const r = usable.find((x) => x.id === Number(m.recipe_id));
    const slot = String(m.slot);
    if (!r || !free.some((f) => f.date === m.date && f.slot === slot) || meals.some((x) => x.date === m.date && x.slot === slot)) continue;
    if (used.has(r.id) && usable.length > free.length) continue;
    used.add(r.id);
    const portions: Record<string, number> = {};
    for (const id of eaters) portions[id] = portionOf(t, id, m.date, slot, r.kcal ?? null);
    meals.push({ date: m.date, slot, recipeId: r.id, title: r.title, reason: String(m.reason ?? '').slice(0, 140), portions, kcal: r.kcal ?? null });
  }
  meals.sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot));
  return { meals, summary: String(out.summary ?? '').slice(0, 400) };
}

// ---------- Testmodus (HB_CLAUDE=mock): plausible Antworten ohne Claude ----------
if (MODE === 'mock') {
  setMock((system, prompt) => {
    if (system === NUTRI_SYSTEM) {
      const ids = [...prompt.matchAll(/### id (\d+): /g)].map((m) => Number(m[1]));
      return JSON.stringify({ recipes: ids.map((id) => ({ id, kcal: 450 + (id * 97) % 400, protein_g: 18 + (id * 7) % 25, carbs_g: 50 + (id * 11) % 40, fat_g: 12 + (id * 5) % 20, fiber_g: 6 })) });
    }
    const slots = [...prompt.matchAll(/- \S+ (\d{4}-\d{2}-\d{2}) \S+ \(slot "(\w+)"\)/g)].map((m) => ({ date: m[1], slot: m[2] }));
    const ids = [...prompt.matchAll(/^- id (\d+): /gm)].map((m) => Number(m[1]));
    return JSON.stringify({
      meals: slots.map((s, i) => ({ date: s.date, slot: s.slot, recipe_id: ids[i % ids.length], reason: i % 2 ? 'Schnell gemacht und alle mögen es.' : 'Sättigend für den Trainingstag.' })),
      summary: 'Abwechslungsreiche Woche mit schnellen Gerichten unter der Woche (Testmodus).',
    });
  });
}

export { mealShare };
