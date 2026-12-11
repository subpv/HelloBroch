// Kalorienbedarf pro Person und Tag, und daraus die Portionsgröße pro Mahlzeit. Reine Rechnung (ohne Datenbank),
// vom Server und von der App benutzt, und testbar.

export interface SportActivity { sport: string; title: string; minutes: number | null; kcal: number | null }
export interface SportDay { date: string; burned: number; planned: number; activities: SportActivity[]; plannedList: SportActivity[] }
export interface SportProfile {
  name: string; sex: 'm' | 'w' | null; age: number | null; heightCm: number | null; weightKg: number | null; bmrKcal: number | null;
  fatPct: number | null; goal: 'abnehmen' | 'halten' | 'zunehmen' | null; goalsText: string; sports: string[];
}

export type Goal = 'abnehmen' | 'halten' | 'zunehmen';
export type Activity = 'wenig' | 'mittel' | 'viel';
export interface PersonBody {
  name: string; birthYear: number | null; sex: string | null; weightKg: number | null; heightCm: number | null;
  activity: Activity | null; goal: Goal | null; portion: number; sport: SportProfile | null;
}
export interface Need {
  kcal: number;            // Bedarf an diesem Tag
  base: number;            // ohne Training
  sport: number;           // Training (verbrannt bzw. geplant)
  proteinG: number | null; // Eiweiß-Ziel
  source: 'sport' | 'profil' | 'alter';
  why: string;             // kurz erklärt, für die Anzeige
}

/** Durchschnittlicher Bedarf von Kindern/Jugendlichen nach Alter (DGE-Richtwerte, mittlere Aktivität, gerundet) */
const KIDS: [number, number, number][] = [ // bis Alter, Mädchen, Jungen
  [3, 1100, 1200], [6, 1400, 1500], [9, 1600, 1800], [12, 1900, 2100], [14, 2200, 2500], [17, 2300, 2900],
];
const PAL: Record<Activity, number> = { wenig: 1.4, mittel: 1.6, viel: 1.8 };
const SLOT_SHARE: Record<string, number> = { frueh: 0.25, mittag: 0.35, abend: 0.35 };
/** Eine „normale“ Erwachsenen-Portion entspricht so viel Tagesbedarf (für Rezepte ohne kcal-Angabe) */
export const REF_KCAL = 2200;

const round = (n: number, step: number) => Math.round(n / step) * step;

export function ageOf(p: PersonBody, year = new Date().getFullYear()) {
  return p.sport?.age ?? (p.birthYear ? year - p.birthYear : null);
}

/** Grundbedarf ohne Sport (kcal/Tag) – null, wenn zu wenig bekannt ist */
export function baseNeed(p: PersonBody, year = new Date().getFullYear()): { kcal: number; bmr: number | null; source: Need['source']; why: string } | null {
  const age = ageOf(p, year);
  const sex = p.sport?.sex ?? (p.sex === 'm' ? 'm' : p.sex === 'w' ? 'w' : null);
  const weight = p.sport?.weightKg ?? p.weightKg, height = p.sport?.heightCm ?? p.heightCm;
  const linked = !!p.sport;
  if (age !== null && age < 18) {
    const row = KIDS.find(([to]) => age <= to) ?? KIDS[KIDS.length - 1];
    const kcal = sex === 'm' ? row[2] : sex === 'w' ? row[1] : (row[1] + row[2]) / 2;
    return { kcal: round(kcal, 50), bmr: null, source: 'alter', why: `Richtwert für ${age} Jahre` };
  }
  if (weight && height && age !== null && sex) {
    const mifflin = 10 * weight + 6.25 * height - 5 * age + (sex === 'm' ? 5 : -161);
    const bmr = p.sport?.bmrKcal ?? mifflin;
    // Mit Sport-Verbindung zählt das Training extra, darum nur „Alltag“ (1,4); sonst die eingestellte Aktivität
    const pal = linked ? 1.4 : PAL[p.activity ?? 'mittel'];
    return { kcal: Math.round(bmr * pal), bmr: Math.round(bmr), source: linked ? 'sport' : 'profil',
      why: `Grundumsatz ${Math.round(bmr)} kcal${p.sport?.bmrKcal ? ' (gemessen)' : ''} × ${String(pal).replace('.', ',')} ${linked ? 'Alltag' : `(${p.activity ?? 'mittel'} aktiv)`}` };
  }
  return null;
}

/** Bedarf an einem Tag: Grundbedarf + Training (an vergangenen Tagen das echte, heute und künftig das geplante) ± Ziel */
export function dayNeed(p: PersonBody, date: string, today: string, day: SportDay | undefined, year = new Date().getFullYear()): Need | null {
  const b = baseNeed(p, year);
  if (!b) return null;
  const sport = !day ? 0 : date < today ? day.burned : date === today ? day.burned + day.planned : day.planned;
  const goal = p.goal ?? p.sport?.goal ?? 'halten';
  const adj = b.source === 'alter' ? 0 : goal === 'abnehmen' ? -400 : goal === 'zunehmen' ? 300 : 0;
  let kcal = b.kcal + sport + adj;
  if (b.bmr) kcal = Math.max(kcal, Math.round(b.bmr * 1.15)); // nie unter den Grundumsatz rutschen
  const weight = p.sport?.weightKg ?? p.weightKg;
  const sporty = sport > 0 || (p.sport?.sports.length ?? 0) > 0;
  const proteinG = weight && b.source !== 'alter' ? Math.round(weight * (goal === 'zunehmen' ? 1.8 : sporty ? 1.4 : 1.0)) : null;
  const parts = [b.why];
  if (sport) parts.push(`+ ${Math.round(sport)} kcal Training${date > today || (date === today && !day?.burned) ? ' (geplant)' : ''}`);
  if (adj) parts.push(`${adj > 0 ? '+' : '−'} ${Math.abs(adj)} kcal Ziel „${goal}“`);
  return { kcal: round(kcal, 10), base: b.kcal, sport: Math.round(sport), proteinG, source: b.source, why: parts.join(' ') };
}

/**
 * Portionsgröße einer Person für eine Mahlzeit (1 = normale Rezeptportion).
 * Mit kcal pro Portion: Anteil der Mahlzeit am Tagesbedarf ÷ kcal; ohne: Bedarf im Verhältnis zu einem Erwachsenen.
 */
export function portionFor(need: Need | null, slot: string, recipeKcal: number | null, fallback: number): number {
  if (!need) return fallback;
  const rel = need.kcal / REF_KCAL;
  let raw = rel;
  if (recipeKcal && recipeKcal >= 150) {
    // Nach kcal gerechnet, aber nicht zu weit weg vom üblichen Hunger: bei einer leichten Suppe gibt es etwas mehr, nicht das Doppelte
    raw = Math.min(rel * 1.35, Math.max(rel * 0.75, (need.kcal * (SLOT_SHARE[slot] ?? 0.35)) / recipeKcal));
  }
  const kid = need.source === 'alter' && need.kcal < 2000;
  return Math.min(kid ? 1.5 : 2, Math.max(kid ? 0.25 : 0.5, round(raw, 0.25)));
}

export const mealShare = (slot: string) => SLOT_SHARE[slot] ?? 0.35;
