import type { Person } from './api';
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
