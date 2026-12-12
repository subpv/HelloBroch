import { signal } from '@preact/signals';
import type { Ingredient } from './shared/units';
import type { Need, SportActivity, SportProfile } from './shared/needs';

export interface Session { serverUrl: string; token: string }

const KEY = 'hb.session';
/** Eigener Server des Besitzers; die Android- und Desktop-App verbinden sich ohne Nachfrage damit (änderbar beim Anmelden). */
export const DEFAULT_SERVER: string = (import.meta as any).env?.VITE_HB_SERVER ?? 'https://hellobroch.maidev.dk';
export const isAndroid = () => (window as any).Capacitor?.getPlatform?.() === 'android';
export const isTauri = () => !!(window as any).__TAURI_INTERNALS__ || location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';
/** Läuft die Oberfläche direkt vom HelloBroch-Server (Browser, Desktop-App nach Weiterleitung)? */
export const servedByServer = () => /^https?:$/.test(location.protocol) && !isAndroid() && !isTauri() && location.port !== '5173';

function load(): Session | null {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return s?.token ? s : null; } catch { return null; }
}
export const session = signal<Session | null>(load());
export function setSession(s: Session | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY);
  session.value = s;
}
export const offline = signal(false);

const base = () => session.value?.serverUrl ?? (servedByServer() ? location.origin : '');
export const cleanUrl = (u: string) => {
  u = u.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//.test(u)) u = 'http://' + u;
  return u;
};
/** Bild-Adressen vom Server ("/images/…") vollständig machen */
export const img = (p: string | null | undefined) => (p ? (p.startsWith('http') ? p : base() + p) : undefined);

export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

// Antworten dieser Adressen werden gespeichert, damit Rezepte, Plan und Einkaufsliste auch ohne Netz da sind.
const CACHE = /^\/api\/(recipes|meals|shopping|persons|pantry|me|needs)/;
// Diese Änderungen werden ohne Netz vorgemerkt und später gesendet (Abhaken im Supermarkt).
const QUEUE = /^\/api\/shopping\/(check|extras\/\d+)$/;
const QKEY = 'hb.queue';

export async function api<T = any>(method: string, path: string, body?: unknown, server = base()): Promise<T> {
  const headers: Record<string, string> = {};
  if (session.value?.token) headers.Authorization = `Bearer ${session.value.token}`;
  let payload: BodyInit | undefined;
  if (body instanceof Blob) { payload = body; headers['Content-Type'] = body.type; }
  else if (body !== undefined) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  let res: Response;
  try {
    res = await fetch(server + path, { method, headers, body: payload, cache: 'no-store' });
  } catch {
    offline.value = true;
    if (method === 'GET' && CACHE.test(path)) {
      const c = localStorage.getItem('hb.cache:' + path);
      if (c) return JSON.parse(c);
    }
    if (method !== 'GET' && QUEUE.test(path)) { queue(method, path, body); return { ok: true, queued: true } as T; }
    throw new ApiError(0, 'Keine Verbindung zum Server');
  }
  offline.value = false;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && session.value && !path.startsWith('/api/auth/')) setSession(null);
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Fehler ${res.status}`);
  if (method === 'GET' && CACHE.test(path)) try { localStorage.setItem('hb.cache:' + path, JSON.stringify(data)); } catch { /* voll */ }
  if (localStorage.getItem(QKEY)) flushQueue();
  return data as T;
}

function queue(method: string, path: string, body: unknown) {
  const q = JSON.parse(localStorage.getItem(QKEY) ?? '[]');
  q.push({ method, path, body });
  localStorage.setItem(QKEY, JSON.stringify(q));
}
let flushing = false;
export async function flushQueue() {
  if (flushing) return;
  flushing = true;
  try {
    let q: { method: string; path: string; body: unknown }[] = JSON.parse(localStorage.getItem(QKEY) ?? '[]');
    while (q.length) {
      const it = q[0];
      try { await fetch(base() + it.path, { method: it.method, headers: { Authorization: `Bearer ${session.value?.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(it.body) }); }
      catch { return; }
      q = q.slice(1);
      localStorage.setItem(QKEY, JSON.stringify(q));
    }
    localStorage.removeItem(QKEY);
  } finally { flushing = false; }
}
addEventListener('online', () => flushQueue());

// ---------- Typen ----------
export interface Me { id: number; username: string; isAdmin: boolean; personId: number | null; version: string }
export interface Person {
  id: number; name: string; userId: number | null; username: string | null; color: string; portion: number; active: boolean;
  allergies: string; dislikes: string; diet: string; birthYear: number | null; sex: string | null; weightKg: number | null; heightCm: number | null;
  activity: 'wenig' | 'mittel' | 'viel' | null; goal: 'abnehmen' | 'halten' | 'zunehmen' | null;
  sport: { url: string; syncedAt: number | null; error: string | null; profile: SportProfile | null } | null;
}
export interface Rating { personId: number; value: number; comment: string }
export interface RecipeSummary {
  id: number; title: string; servings: number; totalMin: number | null; kcal: number | null; tags: string[]; image: string | null;
  ratings: Rating[]; lastCooked: string | null; ing: string[];
  nutrition: Nutrition | null; kcalSource: 'rezept' | 'hand' | 'claude' | null; subtitle: string;
}
export interface Nutrition { kcal: number; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null }
export interface Recipe extends RecipeSummary {
  description: string; prepMin: number | null; ingredients: Ingredient[]; steps: string[]; sourceUrl: string | null;
}
export interface RecipeDraft {
  title: string; description: string; servings: number; prep_min: number | null; total_min: number | null; kcal: number | null;
  tags: string[]; ingredients: Ingredient[]; steps: string[]; imageUrl: string | null; source_url: string;
}
export type Slot = 'frueh' | 'mittag' | 'abend';
export interface Meal {
  id: number; date: string; slot: Slot; recipeId: number | null; title: string; freeTitle: string; image: string | null;
  eaters: number[]; guests: number; servings: number | null; note: string; recipeServings: number | null;
  kcal: number | null; portions: Record<string, number>;
}
export interface AiStatus {
  mode: 'claude' | 'mock' | 'off'; ready: boolean; model: string; lastError: string | null; limitedUntil: string | null; installing?: boolean;
  autoPortions: boolean; missingNutrition: number; jobs: { id: string; kind: string }[];
}
export interface Job<T = unknown> { id: string; kind: string; status: 'running' | 'done' | 'error'; result: T | null; error: string | null }
export interface Suggestion { date: string; slot: Slot; recipeId: number; title: string; reason: string; portions: Record<string, number>; kcal: number | null }
export type NeedDay = (Need & { activities: SportActivity[]; planned: SportActivity[] }) | null;
export interface PersonNeeds { personId: number; days: Record<string, NeedDay> }

/** Auf eine Claude-Aufgabe im Hintergrund warten (fragt alle 2 Sekunden nach) */
export async function waitJob<T>(job: Job<T>, onTick?: (sec: number) => void): Promise<T> {
  const t0 = Date.now();
  let j = job;
  while (j.status === 'running') {
    await new Promise((r) => setTimeout(r, 2000));
    onTick?.(Math.round((Date.now() - t0) / 1000));
    j = await api<Job<T>>('GET', `/api/ai/jobs/${j.id}`);
  }
  if (j.status === 'error') throw new Error(j.error ?? 'Claude hat nicht geantwortet.');
  return j.result as T;
}
export interface ShopLine { key: string; name: string; amount: string; sources: string[]; category: string; checked: boolean; pantry: boolean }
export interface ShopList { from: string; to: string; meals: number; lines: ShopLine[]; extras: { id: number; name: string; checked: boolean }[] }
export interface User { id: number; username: string; isAdmin: boolean; name: string }
