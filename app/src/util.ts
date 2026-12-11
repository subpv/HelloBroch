// Datum als "YYYY-MM-DD" in lokaler Zeit, Wochen beginnen am Montag.
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const today = () => iso(new Date());
export function monday(s: string) { const d = parseIso(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); }
export function weekNumber(s: string) {
  const d = parseIso(s);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const jan4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
}
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const DAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
export const dayShort = (s: string) => DAYS[parseIso(s).getDay()];
export const dayLong = (s: string) => DAYS_LONG[parseIso(s).getDay()];
export const dateShort = (s: string) => { const d = parseIso(s); return `${d.getDate()}.${d.getMonth() + 1}.`; };
export function weekLabel(mon: string) {
  const a = parseIso(mon), b = parseIso(addDays(mon, 6));
  const range = a.getMonth() === b.getMonth() ? `${a.getDate()}.–${b.getDate()}. ${MONTHS[b.getMonth()]}` : `${a.getDate()}. ${MONTHS[a.getMonth()]} – ${b.getDate()}. ${MONTHS[b.getMonth()]}`;
  return `KW ${weekNumber(mon)} · ${range}`;
}
export function ago(s: string | null) {
  if (!s) return '';
  const days = Math.round((parseIso(today()).getTime() - parseIso(s).getTime()) / 86400000);
  if (days <= 0) return 'heute gekocht';
  if (days === 1) return 'gestern gekocht';
  if (days < 14) return `vor ${days} Tagen gekocht`;
  if (days < 60) return `vor ${Math.round(days / 7)} Wochen gekocht`;
  return `vor ${Math.round(days / 30)} Monaten gekocht`;
}
export const SLOT_LABEL = { frueh: 'Frühstück', mittag: 'Mittag', abend: 'Abend' } as const;
export const portionLabel = (p: number) => (p === 1 ? 'Erwachsen' : p === 0.5 ? 'Kind' : p === 0.25 ? 'Kleinkind' : p === 0.75 ? 'Jugendlich / kleiner Hunger' : p === 1.5 ? 'Großer Hunger' : `${String(p).replace('.', ',')} Portionen`);
export const minutes = (m: number | null) => (m ? (m >= 60 ? `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}` : `${m} Min.`) : '');

/** Bild verkleinern (max. 1600 px, JPEG), damit Handyfotos nicht 8 MB groß auf dem Server landen */
export async function shrinkImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((r) => c.toBlob((b) => r(b ?? file), 'image/jpeg', 0.85));
}
