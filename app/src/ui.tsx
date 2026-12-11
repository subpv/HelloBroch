import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Person } from './api';

const P: Record<string, string> = {
  book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5zM4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5',
  calendar: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M8 2v4M16 2v4',
  cart: 'M3 3h2l2.4 12.2a2 2 0 0 0 2 1.8h8.8a2 2 0 0 0 2-1.6L22 7H6M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  more: 'M4 6h16M4 12h16M4 18h16',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  back: 'M15 18l-6-6 6-6',
  next: 'M9 18l6-6-6-6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  check: 'M20 6L9 17l-5-5',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  camera: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  flame: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.6 1.3 2.8 2.5 2.8z',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  close: 'M18 6L6 18M6 6l12 12',
  share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
  minus: 'M5 12h14',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
  sparkle: 'M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z',
  dots: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
};
export function Icon({ name, size = 22 }: { name: keyof typeof P | string; size?: number }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[name] ?? ''} />
    </svg>
  );
}

export function Avatar({ p, size = 30, dim = false }: { p: Person | undefined; size?: number; dim?: boolean }) {
  if (!p) return null;
  return <span class={`avatar ${dim ? 'dim' : ''}`} style={{ background: p.color, width: size, height: size, fontSize: size * 0.45 }} title={p.name}>{p.name.slice(0, 1).toUpperCase()}</span>;
}

// Platzhalter für Rezepte ohne Foto: ein passendes Essens-Emoji auf warmem Verlauf
const FOOD: [RegExp, string][] = [
  [/pfannkuchen|crêpe|crepe|waffel|pancake/, '🥞'], [/suppe|eintopf|brühe/, '🍲'], [/curry|dal\b|dal$|linsen/, '🍛'],
  [/spaghetti|pasta|nudel|lasagne|penne|tagliatelle|carbonara|bolognese/, '🍝'], [/pizza|flammkuchen/, '🍕'], [/burger/, '🍔'],
  [/salat|bowl/, '🥗'], [/ofen|blech|auflauf|gratin/, '🥘'], [/reis|risotto|paella/, '🍚'], [/fisch|lachs|thunfisch/, '🐟'],
  [/hähnchen|huhn|chicken|pute/, '🍗'], [/steak|rind|schnitzel|braten|gulasch/, '🥩'], [/wrap|taco|burrito|tortilla|quesadilla/, '🌯'],
  [/kartoffel|pommes|rösti/, '🥔'], [/brot|toast|sandwich|brotzeit/, '🥪'], [/kuchen|torte|muffin/, '🍰'], [/ei\b|omelett|rührei/, '🍳'],
  [/müsli|porridge|haferbrei/, '🥣'], [/auswärts|restaurant/, '🍽️'], [/reste/, '🥡'], [/bestell|liefer|döner/, '🛵'], [/fällt aus/, '🚫'],
];
export function foodEmoji(title: string, tags: string[] = []) {
  const t = (title + ' ' + tags.join(' ')).toLowerCase();
  return FOOD.find(([re]) => re.test(t))?.[1] ?? '🍽️';
}
const WARM = [18, 38, 60, 100, 150, 200, 265, 330];
export function Thumb({ src, title, tags, class: cls = '' }: { src?: string; title: string; tags?: string[]; class?: string }) {
  if (src) return <div class={`thumb ${cls}`}><img src={src} alt="" loading="lazy" /></div>;
  // Jedes Gericht bekommt seinen eigenen, gleichbleibenden Farbton, damit die Karten nicht alle gleich aussehen
  let h = 0;
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return <div class={`thumb ph ${cls}`} style={{ '--hue': WARM[h % WARM.length] }}><span class="thumb-ph" aria-hidden="true">{foodEmoji(title, tags)}</span></div>;
}

/** Person mit kleinem Bewertungs-Emoji unten rechts */
export function RatedAvatar({ p, value, size = 24 }: { p: Person; value: number; size?: number }) {
  return <span class="rated" title={`${p.name}: ${RATING_TEXT[value]}`}><Avatar p={p} size={size} /><span class="rated-badge">{RATING[value]}</span></span>;
}

export const RATING = { 1: '😋', 0: '😐', [-1]: '🙅' } as Record<number, string>;
export const RATING_TEXT = { 1: 'mag ich', 0: 'geht so', [-1]: 'mag ich nicht' } as Record<number, string>;

/** Fenster, das unten hereinfährt (Handy) bzw. mittig erscheint (Desktop) */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ComponentChildren; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    document.body.classList.add('sheet-open');
    return () => { removeEventListener('keydown', k); document.body.classList.remove('sheet-open'); };
  }, []);
  return (
    <div class="sheet-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <div class="sheet-head"><h2>{title}</h2><button class="icon-btn" onClick={onClose} aria-label="Schließen"><Icon name="close" /></button></div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 50, step = 1, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label?: string }) {
  return (
    <span class="stepper">
      <button type="button" class="icon-btn" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label="weniger"><Icon name="minus" size={18} /></button>
      <span class="stepper-val">{String(value).replace('.', ',')}{label ? ` ${label}` : ''}</span>
      <button type="button" class="icon-btn" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label="mehr"><Icon name="plus" size={18} /></button>
    </span>
  );
}

export const Empty = ({ icon, title, children }: { icon: string; title: string; children?: ComponentChildren }) => (
  <div class="empty"><div class="empty-icon"><Icon name={icon} size={36} /></div><h3>{title}</h3>{children}</div>
);

/** Liste von Wörtern als Chips: antippen zum Entfernen, Vorschläge zum Antippen, eigenes Wort eintippen */
export function TagInput({ value, onChange, suggestions, placeholder, hard }: { value: string[]; onChange: (v: string[]) => void; suggestions: string[]; placeholder: string; hard?: boolean }) {
  const [text, setText] = useState('');
  const has = (w: string) => value.some((x) => x.toLowerCase() === w.toLowerCase());
  const add = (w: string) => { const t = w.trim(); if (t && !has(t)) onChange([...value, t]); setText(''); };
  return (
    <div class="tag-input">
      {value.length > 0 && (
        <div class="chips">
          {value.map((w) => <button type="button" class={`chip on ${hard ? 'hard' : ''}`} onClick={() => onChange(value.filter((x) => x !== w))} aria-label={`${w} entfernen`}>{w} <span aria-hidden="true">×</span></button>)}
        </div>
      )}
      <div class="add-row">
        <input value={text} placeholder={placeholder} onInput={(e) => { const v = e.currentTarget.value; if (/[,;]$/.test(v)) add(v.slice(0, -1)); else setText(v); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text); } }} />
        <button type="button" class="btn" onClick={() => add(text)} aria-label="Hinzufügen"><Icon name="plus" size={18} /></button>
      </div>
      <div class="chips suggest">
        {suggestions.filter((s) => !has(s)).map((s) => <button type="button" class="chip" onClick={() => add(s)}>+ {s}</button>)}
      </div>
    </div>
  );
}
