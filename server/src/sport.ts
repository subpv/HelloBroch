// Verbindung zur Sport-App (subpv/sport): pro Person ein Schlüssel aus Sport („HelloBroch verbinden“).
// HelloBroch holt damit regelmäßig Körperdaten, Ziel, verbrannte und geplante Trainings-Kalorien.
// Schnittstelle: docs/SPORT-SCHNITTSTELLE.md
import { all, get, run } from './db.ts';
import type { SportActivity, SportDay, SportProfile } from '../../app/src/shared/needs.ts';
export type { SportDay, SportProfile };

const DAY = 86400_000;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayYmd = () => ymd(new Date());
export const addDaysYmd = (s: string, n: number) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };

const num = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return v !== null && v !== undefined && v !== '' && Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10) / 10 : null;
};
const text = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Antwort von Sport prüfen und in unser Format bringen (fremde Daten: nur bekannte Felder, plausible Zahlen) */
export function parseSportReply(j: any): { profile: SportProfile; days: SportDay[] } {
  if (!j || typeof j !== 'object' || Number(j.version) !== 1 || !Array.isArray(j.days)) throw new Error('Sport hat unerwartet geantwortet (Version 1 erwartet).');
  const a = j.athlete ?? {};
  const sex = /^(m|male|mann)$/i.test(a.sex ?? '') ? 'm' : /^(f|w|female|frau)$/i.test(a.sex ?? '') ? 'w' : null;
  const goal = a.goal === 'lose' ? 'abnehmen' : a.goal === 'gain' ? 'zunehmen' : a.goal === 'keep' ? 'halten' : null;
  const profile: SportProfile = {
    name: text(a.name, 40), sex, age: num(a.age, 3, 110), heightCm: num(a.height_cm, 80, 250), weightKg: num(a.weight_kg, 15, 300),
    bmrKcal: num(a.bmr_kcal, 500, 5000), fatPct: num(a.fat_pct, 1, 75), goal, goalsText: text(a.goals_text, 300),
    sports: Array.isArray(a.sports) ? a.sports.map((s: unknown) => text(s, 30)).filter(Boolean).slice(0, 10) : [],
  };
  const act = (x: any, kcalKey: string): SportActivity => ({ sport: text(x?.sport, 30) || 'sport', title: text(x?.title, 80), minutes: num(x?.minutes, 0, 1440), kcal: num(x?.[kcalKey], 0, 10000) });
  const days: SportDay[] = j.days.filter((d: any) => /^\d{4}-\d{2}-\d{2}$/.test(d?.date ?? '')).slice(0, 120).map((d: any) => ({
    date: d.date, burned: num(d.burned_kcal, 0, 10000) ?? 0, planned: num(d.planned_kcal, 0, 10000) ?? 0,
    activities: Array.isArray(d.activities) ? d.activities.slice(0, 20).map((x: any) => act(x, 'kcal')) : [],
    plannedList: Array.isArray(d.planned) ? d.planned.slice(0, 20).map((x: any) => act(x, 'kcal_est')) : [],
  }));
  return { profile, days };
}

export function cleanSportUrl(u: string) {
  u = u.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
  let url: URL;
  try { url = new URL(u); } catch { throw new Error('Die Sport-Adresse stimmt nicht, z. B. https://sport.maidev.dk'); }
  if (!/^https?:$/.test(url.protocol)) throw new Error('Die Sport-Adresse muss mit http:// oder https:// anfangen.');
  return url.origin + url.pathname.replace(/\/+$/, '');
}

/** Bei Sport nachfragen (14 Tage zurück, 14 Tage voraus) und speichern */
export async function syncSport(personId: number, override?: { url: string; key: string }) {
  const p = get<{ sport_url: string | null; sport_key: string | null }>('SELECT sport_url, sport_key FROM persons WHERE id = ?', personId);
  const url = override?.url ?? p?.sport_url, key = override?.key ?? p?.sport_key;
  if (!url || !key) throw new Error('Diese Person ist nicht mit Sport verbunden.');
  const from = addDaysYmd(todayYmd(), -14), to = addDaysYmd(todayYmd(), 14);
  let res: Response;
  try {
    res = await fetch(`${url}/api/link/hellobroch?from=${from}&to=${to}`, { headers: { authorization: `Bearer ${key}`, accept: 'application/json', 'user-agent': 'HelloBroch' }, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new Error(`Sport ist unter ${url} nicht erreichbar.`);
  }
  if (res.status === 401 || res.status === 403) throw new Error('Sport kennt diesen Schlüssel nicht (mehr). Bitte in Sport einen neuen erstellen.');
  if (res.status === 404) throw new Error('Diese Sport-Version kann sich noch nicht mit HelloBroch verbinden (Update von Sport nötig).');
  if (!res.ok) throw new Error(`Sport antwortet mit Fehler ${res.status}.`);
  const { profile, days } = parseSportReply(await res.json().catch(() => null));
  const now = Date.now();
  if (override) run('UPDATE persons SET sport_url = ?, sport_key = ? WHERE id = ?', override.url, override.key, personId);
  run('UPDATE persons SET sport_profile = ?, sport_synced_at = ?, sport_error = NULL WHERE id = ?', JSON.stringify(profile), now, personId);
  run('DELETE FROM sport_days WHERE person_id = ? AND date BETWEEN ? AND ?', personId, from, to);
  const ins = 'INSERT OR REPLACE INTO sport_days(person_id, date, burned, planned, activities, planned_list) VALUES (?,?,?,?,?,?)';
  for (const d of days) run(ins, personId, d.date, d.burned, d.planned, JSON.stringify(d.activities), JSON.stringify(d.plannedList));
  run('DELETE FROM sport_days WHERE date < ?', addDaysYmd(todayYmd(), -60));
  return profile;
}

/** Alle verbundenen Personen auffrischen, wenn die letzte Abfrage älter als `maxAgeMin` ist */
export async function syncAll(maxAgeMin = 30) {
  const due = all<{ id: number }>('SELECT id FROM persons WHERE sport_key IS NOT NULL AND (sport_synced_at IS NULL OR sport_synced_at < ?)', Date.now() - maxAgeMin * 60_000);
  for (const p of due) {
    try { await syncSport(p.id); } catch (e) { run('UPDATE persons SET sport_error = ?, sport_synced_at = ? WHERE id = ?', (e as Error).message, Date.now(), p.id); }
  }
}

export function sportDays(personId: number, from: string, to: string): Map<string, SportDay> {
  const rows = all('SELECT * FROM sport_days WHERE person_id = ? AND date BETWEEN ? AND ?', personId, from, to);
  return new Map(rows.map((r) => [r.date, { date: r.date, burned: r.burned, planned: r.planned, activities: JSON.parse(r.activities), plannedList: JSON.parse(r.planned_list) }]));
}

export const DAY_MS = DAY;
