import type { Person, RecipeSummary } from './api';
import { personById } from './state';
import { dietGroups, findFoods, splitList } from './shared/dislikes';

export type ConflictKind = 'allergie' | 'ernaehrung' | 'mag-nicht';
export interface Conflict { person: Person; kind: ConflictKind; word: string; hits: string[] }

/** Wer aus `ids` hat ein Problem mit diesen Zutaten? Allergien zuerst. */
export function conflicts(names: string[], title: string, ids: number[]): Conflict[] {
  const out: Conflict[] = [];
  for (const id of ids) {
    const p = personById(id);
    if (!p) continue;
    for (const h of findFoods(splitList(p.allergies), names, title)) out.push({ person: p, kind: 'allergie', ...h });
    for (const h of findFoods(dietGroups(p.diet), names, title)) out.push({ person: p, kind: 'ernaehrung', ...h });
    for (const h of findFoods(splitList(p.dislikes), names, title)) out.push({ person: p, kind: 'mag-nicht', ...h });
  }
  const rank = { allergie: 0, ernaehrung: 1, 'mag-nicht': 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/** Kurzer Satz: „Jonas mag nicht: Käse (Feta, Parmesan)“ */
export function conflictText(c: Conflict, withHits = true) {
  const hits = withHits && c.hits.length && !(c.hits.length === 1 && c.hits[0].toLowerCase() === c.word.toLowerCase()) ? ` (${c.hits.join(', ')})` : '';
  if (c.kind === 'allergie') return `⚠️ ${c.person.name} – Allergie: ${c.word}${hits}`;
  if (c.kind === 'ernaehrung') return `${c.person.name} isst ${c.person.diet.toLowerCase()}: ${c.word}${hits}`;
  return `${c.person.name} mag nicht: ${c.word}${hits}`;
}

/** Kleine Etiketten auf dem Rezeptbild, wie bei Kochboxen: Schnell, Veggie, Eiweißreich, Leicht, Familienliebling */
export function badgesFor(r: RecipeSummary): { label: string; tone: 'green' | 'lime' | 'orange' }[] {
  const out: { label: string; tone: 'green' | 'lime' | 'orange' }[] = [];
  const tags = r.tags.map((t) => t.toLowerCase());
  const loves = r.ratings.filter((x) => x.value === 1).length;
  if (loves >= 2 && !r.ratings.some((x) => x.value === -1)) out.push({ label: 'Familienliebling', tone: 'orange' });
  if (r.totalMin && r.totalMin <= 30) out.push({ label: 'Schnell', tone: 'green' });
  if (tags.some((t) => /vegan/.test(t))) out.push({ label: 'Vegan', tone: 'lime' });
  else if (tags.some((t) => /vegetar|veggie/.test(t))) out.push({ label: 'Veggie', tone: 'lime' });
  if ((r.nutrition?.protein ?? 0) >= 30) out.push({ label: 'Eiweißreich', tone: 'green' });
  else if (r.kcal && r.kcal <= 550) out.push({ label: 'Leicht', tone: 'lime' });
  return out.slice(0, 2);
}

/** 1.25 → „1¼“, 0.5 → „½“ */
export function portionStr(n: number) {
  const whole = Math.floor(n + 1e-9), rest = Math.round((n - whole) * 4);
  const frac = ['', '¼', '½', '¾'][rest] ?? '';
  return `${whole || !frac ? whole : ''}${frac}`;
}
export const kcalStr = (n: number | null | undefined) => (n ? `${Math.round(n).toLocaleString('de-DE')} kcal` : '');
