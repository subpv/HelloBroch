import { useEffect, useState } from 'preact/hooks';
import { api, isAndroid, type ShopLine, type ShopList } from '../api';
import { fail, go, refresh, say, week } from '../state';
import { Empty, Icon, Sheet } from '../ui';
import { addDays, monday, today, weekLabel } from '../util';
import { CATEGORIES } from '../shared/categories';

export function ShoppingPage() {
  const mon = week.value;
  const to = addDays(mon, 6);
  const [list, setList] = useState<ShopList | null>(null);
  const [extra, setExtra] = useState('');
  const [menu, setMenu] = useState<ShopLine | null>(null);
  const [showPantry, setShowPantry] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const load = () => api<ShopList>('GET', `/api/shopping?from=${mon}&to=${to}`).then(setList).catch(fail);
  useEffect(() => { load(); }, [mon, refresh.value]);

  if (!list) return <div class="page"><p class="muted pad">Lädt …</p></div>;
  const main = list.lines.filter((l) => !l.pantry);
  const pantry = list.lines.filter((l) => l.pantry);
  const open = main.filter((l) => !l.checked).length + list.extras.filter((e) => !e.checked).length;
  const total = main.length + list.extras.length;
  const done = total - open;

  async function toggle(l: ShopLine) {
    setList({ ...list!, lines: list!.lines.map((x) => (x.key === l.key ? { ...x, checked: !x.checked } : x)) });
    await api('POST', '/api/shopping/check', { from: mon, to, key: l.key, checked: !l.checked }).catch(fail);
  }
  async function toggleExtra(id: number, checked: boolean) {
    setList({ ...list!, extras: list!.extras.map((x) => (x.id === id ? { ...x, checked } : x)) });
    await api('PUT', `/api/shopping/extras/${id}`, { checked }).catch(fail);
  }
  async function addExtra(e: Event) {
    e.preventDefault();
    if (!extra.trim()) return;
    await api('POST', '/api/shopping/extras', { name: extra.trim() }).then(() => { setExtra(''); load(); }).catch(fail);
  }
  function share() {
    const lines: string[] = [`Einkauf ${weekLabel(mon)}`];
    let cat = '';
    for (const l of main.filter((x) => !x.checked)) {
      if (l.category !== cat) { cat = l.category; lines.push('', cat); }
      lines.push(`- ${l.amount ? l.amount + ' ' : ''}${cap(l.name)}`);
    }
    const ex = list!.extras.filter((x) => !x.checked);
    if (ex.length) { lines.push('', 'Sonstiges'); ex.forEach((x) => lines.push(`- ${x.name}`)); }
    shareText(lines.join('\n'));
  }

  // Abgehaktes rutscht in jeder Abteilung nach unten, Offenes bleibt oben
  const sortDone = <T extends { checked: boolean }>(xs: T[]) => [...xs.filter((x) => !x.checked), ...xs.filter((x) => x.checked)];
  const groups = CATEGORIES.map((c) => ({ c, items: sortDone(main.filter((l) => l.category === c && !(hideDone && l.checked))) })).filter((g) => g.items.length);
  async function removeExtra(x: ShopList['extras'][number]) {
    try { await api('DELETE', `/api/shopping/extras/${x.id}`); } catch (e) { fail(e); return; }
    load();
    say(`${x.name} gelöscht`, () => api('POST', '/api/shopping/extras', { name: x.name }).then(load).catch(fail));
  }

  return (
    <div class="page shopping">
      <header class="page-head">
        <h1>Einkauf</h1>
        <div class="week-nav">
          <button class="icon-btn" onClick={() => (week.value = addDays(mon, -7))} aria-label="Vorige Woche"><Icon name="back" /></button>
          {mon !== monday(today()) && <button class="btn ghost small" onClick={() => (week.value = monday(today()))}>Diese Woche</button>}
          <button class="icon-btn" onClick={() => (week.value = addDays(mon, 7))} aria-label="Nächste Woche"><Icon name="next" /></button>
        </div>
      </header>
      <p class="week-label">{weekLabel(mon)} · {list.meals} {list.meals === 1 ? 'Gericht' : 'Gerichte'}</p>
      {total > 0 && (
        <div class={`progress ${open === 0 ? 'all' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <div class="progress-bar"><span style={{ width: `${(done / total) * 100}%` }} /></div>
          <span class="progress-text">{open === 0 ? 'Alles im Korb 🎉' : `${done} von ${total} im Korb`}</span>
        </div>
      )}
      <div class="row wrap">
        <button class="btn small" onClick={share}><Icon name="share" size={16} /> Teilen</button>
        <button class={`btn small ${hideDone ? 'on' : ''}`} onClick={() => setHideDone(!hideDone)}><Icon name="check" size={16} /> {hideDone ? 'Erledigte zeigen' : 'Erledigte ausblenden'}</button>
      </div>

      <form class="add-row" onSubmit={addExtra}>
        <input value={extra} onInput={(e) => setExtra(e.currentTarget.value)} placeholder="Dazuschreiben, z. B. Klopapier" />
        <button class="btn primary" aria-label="Hinzufügen"><Icon name="plus" size={18} /></button>
      </form>

      {list.extras.length > 0 && (
        <section class="shop-group">
          <h3>Dazugeschrieben</h3>
          {sortDone(list.extras.filter((x) => !(hideDone && x.checked))).map((x) => (
            <div class={`shop-item ${x.checked ? 'done' : ''}`}>
              <button class="check" onClick={() => toggleExtra(x.id, !x.checked)} aria-pressed={x.checked}>{x.checked && <Icon name="check" size={16} />}</button>
              <span class="grow" onClick={() => toggleExtra(x.id, !x.checked)}><b>{cap(x.name)}</b></span>
              <button class="icon-btn small" onClick={() => removeExtra(x)} aria-label={`${x.name} löschen`}><Icon name="close" size={16} /></button>
            </div>
          ))}
          {list.extras.some((x) => x.checked) && <button class="btn ghost small" onClick={() => api('POST', '/api/shopping/extras/clear').then(load)}>Erledigte löschen</button>}
        </section>
      )}

      {list.meals === 0 && list.extras.length === 0 ? (
        <Empty icon="cart" title="Noch nichts zu kaufen">
          <p>Plane im Wochenplan, was es diese Woche gibt. Die Zutaten landen dann automatisch hier.</p>
          <button class="btn primary" onClick={() => go('/woche')}>Zum Wochenplan</button>
        </Empty>
      ) : (
        <div class="shop-groups">
          {groups.map((g) => (
            <section class="shop-group">
              <h3>{g.c} <span class="count">{g.items.filter((l) => !l.checked).length || '✓'}</span></h3>
              {g.items.map((l) => <Item key={l.key} l={l} onToggle={() => toggle(l)} onMenu={() => setMenu(l)} />)}
            </section>
          ))}
        </div>
      )}

      {pantry.length > 0 && (
        <section class="shop-group pantry">
          <button class="pantry-head" onClick={() => setShowPantry(!showPantry)}>
            <Icon name="box" size={18} /> <span class="grow">Vorrat – hast du das noch? ({pantry.length})</span><Icon name={showPantry ? 'minus' : 'plus'} size={18} />
          </button>
          {showPantry && pantry.map((l) => <Item l={l} onToggle={() => toggle(l)} onMenu={() => setMenu(l)} />)}
        </section>
      )}
      {menu && <ItemMenu l={menu} onClose={() => setMenu(null)} onChanged={() => { setMenu(null); load(); }} />}
    </div>
  );
}

/** Erster Buchstabe groß („rote Paprika“ → „Rote Paprika“) */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Teilen: Android-Teilen-Menü (WhatsApp, Signal …), sonst Web-Teilen, sonst in die Zwischenablage */
async function shareText(text: string) {
  if (isAndroid()) {
    try { const { Share } = await import('@capacitor/share'); await Share.share({ title: 'Einkaufsliste', text, dialogTitle: 'Einkaufsliste teilen' }); return; } catch { /* abgebrochen oder fehlt */ return; }
  }
  if (navigator.share) { navigator.share({ title: 'Einkaufsliste', text }).catch(() => {}); return; }
  try { await navigator.clipboard.writeText(text); say('Liste kopiert'); return; } catch { /* kein Zugriff */ }
  const ta = document.createElement('textarea');
  ta.value = text; document.body.appendChild(ta); ta.select();
  const ok = document.execCommand('copy'); ta.remove();
  say(ok ? 'Liste kopiert' : 'Kopieren ging nicht');
}

function Item({ l, onToggle, onMenu }: { l: ShopLine; onToggle: () => void; onMenu: () => void }) {
  return (
    <div class={`shop-item ${l.checked ? 'done' : ''}`}>
      <button class="check" onClick={onToggle} aria-pressed={l.checked} aria-label={l.name}>{l.checked && <Icon name="check" size={16} />}</button>
      <span class="grow" onClick={onToggle}>
        <b>{cap(l.name)}</b>{l.amount && <span class="amount"> {l.amount}</span>}
        <span class="sources">{l.sources.join(' · ')}</span>
      </span>
      <button class="icon-btn small" onClick={onMenu} aria-label="Abteilung oder Vorrat ändern"><Icon name="dots" size={18} /></button>
    </div>
  );
}

function ItemMenu({ l, onClose, onChanged }: { l: ShopLine; onClose: () => void; onChanged: () => void }) {
  return (
    <Sheet title={cap(l.name)} onClose={onClose}>
      <div class="form">
        <div class="field-label">Abteilung im Supermarkt</div>
        <div class="chips">
          {CATEGORIES.map((c) => <button class={`chip ${l.category === c ? 'on' : ''}`} onClick={() => api('POST', '/api/shopping/category', { key: l.key, category: c }).then(onChanged).catch(fail)}>{c}</button>)}
        </div>
        {l.pantry
          ? <button class="btn" onClick={() => api('DELETE', `/api/pantry/${encodeURIComponent(l.key)}`).then(onChanged).catch(fail)}><Icon name="box" size={18} /> Nicht mehr als Vorrat behandeln</button>
          : <button class="btn" onClick={() => api('POST', '/api/pantry', { name: l.name }).then(onChanged).catch(fail)}><Icon name="box" size={18} /> Habe ich immer da (Vorrat)</button>}
        <p class="muted small">Vorrat landet nicht auf der normalen Liste, sondern unten unter „Hast du das noch?“.</p>
      </div>
    </Sheet>
  );
}
