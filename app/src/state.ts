import { signal, computed } from '@preact/signals';
import { api, type AiStatus, type Me, type Person, type RecipeSummary } from './api';
import { monday, today } from './util';

export const me = signal<Me | null>(null);
export const persons = signal<Person[]>([]);
export const recipes = signal<RecipeSummary[]>([]);
/** Montag der Woche, die im Plan und in der Einkaufsliste gezeigt wird */
export const week = signal(monday(today()));
export const myPerson = computed(() => persons.value.find((p) => p.id === me.value?.personId) ?? null);
export const personById = (id: number) => persons.value.find((p) => p.id === id);

/** Zählt hoch, wenn die App wieder in den Vordergrund kommt: Seiten laden dann neu (Änderungen der Familie) */
export const refresh = signal(0);
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 20_000) refresh.value++;
});

export type Toast = { msg: string; undo?: () => void };
export const toast = signal<Toast | null>(null);
let tt: ReturnType<typeof setTimeout>;
/** Kurze Meldung unten; mit `undo` erscheint ein „Rückgängig“-Knopf (und sie bleibt etwas länger stehen) */
export function say(msg: string, undo?: () => void) {
  toast.value = { msg, undo }; clearTimeout(tt);
  tt = setTimeout(() => (toast.value = null), undo ? 6000 : 3200);
}
export function closeToast() { clearTimeout(tt); toast.value = null; }
export const fail = (e: unknown) => say((e as Error)?.message ?? String(e));

export async function loadBase() {
  const [m, p] = await Promise.all([api<Me>('GET', '/api/me'), api<Person[]>('GET', '/api/persons')]);
  me.value = m; persons.value = p;
  loadRecipes().catch(() => {});
  loadAi(); loadPantry();
}
/** Claude: eingerichtet? Limit? Läuft gerade etwas? */
export const ai = signal<AiStatus | null>(null);
export const loadAi = () => api<AiStatus>('GET', '/api/ai/status').then((a) => (ai.value = a)).catch(() => {});
export const pantryKeys = signal<Set<string>>(new Set());
export const loadPantry = () => api<{ key: string }[]>('GET', '/api/pantry').then((p) => (pantryKeys.value = new Set(p.map((x) => x.key)))).catch(() => {});

export async function loadPersons() { persons.value = await api<Person[]>('GET', '/api/persons'); }
export async function loadRecipes() { recipes.value = await api<RecipeSummary[]>('GET', '/api/recipes'); }

// ---------- Navigation über den #-Teil der Adresse (geht im Browser, in Android und in der Desktop-App gleich) ----------
export const route = signal(location.hash.slice(1) || '/rezepte');
addEventListener('hashchange', () => { route.value = location.hash.slice(1) || '/rezepte'; });
export const go = (r: string) => { location.hash = r; };
export const back = (fallback: string) => { if (history.length > 1) history.back(); else go(fallback); };
