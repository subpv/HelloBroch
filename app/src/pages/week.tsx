import { useEffect, useRef, useState } from 'preact/hooks';
import { api, img, type Meal, type RecipeSummary, type Slot } from '../api';
import { fail, go, loadRecipes, persons, personById, recipes, refresh, say, week } from '../state';
import { Avatar, Icon, RATING, Sheet, Stepper, Thumb } from '../ui';
import { addDays, dateShort, dayLong, monday, SLOT_LABEL, today, weekLabel, minutes } from '../util';

export function WeekPage() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [edit, setEdit] = useState<{ meal?: Meal; date: string } | null>(null);
  const mon = week.value;
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const load = () => api<Meal[]>('GET', `/api/meals?from=${mon}&to=${addDays(mon, 6)}`).then(setMeals).catch(fail);
  useEffect(() => { load(); loadRecipes().catch(() => {}); }, [mon, refresh.value]);
  const t = today();
  // Beim ersten Öffnen der aktuellen Woche zum heutigen Tag springen (auf dem Handy liegen sonst die vergangenen Tage oben)
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !meals.length && mon !== monday(t)) return;
    const el = document.querySelector('.day.today');
    if (el && t !== mon) { jumped.current = true; el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); }
  }, [meals]);

  return (
    <div class="page">
      <header class="page-head">
        <h1>Woche</h1>
        <div class="week-nav">
          <button class="icon-btn" onClick={() => (week.value = addDays(mon, -7))} aria-label="Vorige Woche"><Icon name="back" /></button>
          {mon !== monday(t) && <button class="btn ghost small" onClick={() => (week.value = monday(t))}>Heute</button>}
          <button class="icon-btn" onClick={() => (week.value = addDays(mon, 7))} aria-label="Nächste Woche"><Icon name="next" /></button>
        </div>
      </header>
      <p class="week-label">{weekLabel(mon)}{meals.length > 0 && <> · {new Set(meals.map((m) => m.date)).size} von 7 Tagen geplant</>}</p>
      <div class="days">
        {days.map((d) => {
          const dm = meals.filter((m) => m.date === d);
          return (
            <section class={`day ${d === t ? 'today' : ''} ${d < t ? 'past' : ''}`}>
              <div class="day-head">
                <h3>{dayLong(d)} <span class="muted">{dateShort(d)}</span>{d === t && <span class="today-tag">Heute</span>}</h3>
                <button class="icon-btn small" onClick={() => setEdit({ date: d })} aria-label={`Essen für ${dayLong(d)} eintragen`}><Icon name="plus" size={20} /></button>
              </div>
              <div class="day-meals">
                {dm.length === 0 ? <button class="day-empty" onClick={() => setEdit({ date: d })}>Noch nichts geplant</button> : dm.map((m) => <MealRow m={m} onClick={() => setEdit({ meal: m, date: d })} />)}
              </div>
            </section>
          );
        })}
      </div>
      <button class="btn primary big" onClick={() => go('/einkauf')}><Icon name="cart" size={18} /> Einkaufsliste für diese Woche</button>
      {edit && <MealSheet date={edit.date} meal={edit.meal} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function MealRow({ m, onClick }: { m: Meal; onClick: () => void }) {
  const eaters = m.eaters.map(personById).filter(Boolean);
  const missing = persons.value.filter((p) => p.active && !m.eaters.includes(p.id));
  return (
    <button class={`meal ${m.recipeId ? '' : 'free'}`} onClick={onClick}>
      <Thumb class="meal-thumb" src={img(m.image)} title={m.title} />
      <div class="meal-body">
        <div class="meal-slot">{SLOT_LABEL[m.slot]}</div>
        <div class="meal-title">{m.title}</div>
        <div class="meal-who">
          {eaters.map((p) => <Avatar p={p!} size={20} />)}
          {m.guests > 0 && <span class="guest">+{m.guests} {m.guests === 1 ? 'Gast' : 'Gäste'}</span>}
          {missing.length > 0 && <span class="muted small">ohne {missing.map((p) => p.name).join(', ')}</span>}
        </div>
        {m.note && <div class="muted small">{m.note}</div>}
      </div>
    </button>
  );
}

const FREE = ['Auswärts', 'Reste', 'Bestellen', 'Brotzeit', 'Fällt aus'];

/** Warnungen für ein Rezept bei diesen Mitessern: wer mag es nicht, Allergien */
function warnings(r: RecipeSummary, eaters: number[]) {
  const out: { text: string; hard: boolean }[] = [];
  for (const id of eaters) {
    const p = personById(id);
    if (!p) continue;
    const words = (s: string) => s.split(/[,;\n]/).map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 3);
    const hit = (w: string) => r.ing.some((i) => i.includes(w)) || r.title.toLowerCase().includes(w);
    for (const w of words(p.allergies)) if (hit(w)) out.push({ text: `⚠️ ${p.name}: ${w}`, hard: true });
    for (const w of words(p.dislikes)) if (hit(w)) out.push({ text: `${p.name} mag kein ${w}`, hard: false });
    if (r.ratings.find((x) => x.personId === id)?.value === -1) out.push({ text: `${RATING[-1]} ${p.name}`, hard: false });
  }
  return out;
}

function score(r: RecipeSummary, eaters: number[]) {
  let s = 0;
  for (const id of eaters) { const v = r.ratings.find((x) => x.personId === id)?.value; s += v === 1 ? 2 : v === -1 ? -3 : v === 0 ? 0 : 0.5; }
  if (r.lastCooked && r.lastCooked >= addDays(today(), -10)) s -= 3; // gerade erst gegessen
  if (warnings(r, eaters).some((w) => w.hard)) s -= 20;
  return s;
}

function MealSheet({ date, meal, onClose, onSaved }: { date: string; meal?: Meal; onClose: () => void; onSaved: () => void }) {
  const [slot, setSlot] = useState<Slot>(meal?.slot ?? 'abend');
  const [recipeId, setRecipeId] = useState<number | null>(meal?.recipeId ?? null);
  const [title, setTitle] = useState(meal?.freeTitle ?? '');
  const [eaters, setEaters] = useState<number[]>(meal?.eaters ?? persons.value.filter((p) => p.active).map((p) => p.id));
  const [guests, setGuests] = useState(meal?.guests ?? 0);
  const [note, setNote] = useState(meal?.note ?? '');
  const [mode, setMode] = useState<'rezept' | 'frei'>(meal && !meal.recipeId ? 'frei' : 'rezept');
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState(!meal);

  const portions = eaters.reduce((s, id) => s + (personById(id)?.portion ?? 1), 0) + guests;
  const chosen = recipes.value.find((r) => r.id === recipeId);
  const list = recipes.value
    .filter((r) => !q || r.title.toLowerCase().includes(q.toLowerCase()) || r.tags.some((t) => t.toLowerCase().includes(q.toLowerCase())))
    .map((r) => ({ r, s: score(r, eaters) }))
    .sort((a, b) => b.s - a.s || a.r.title.localeCompare(b.r.title, 'de'));

  async function save() {
    if (mode === 'rezept' && !recipeId) { say('Bitte ein Rezept wählen'); return; }
    if (mode === 'frei' && !title.trim()) { say('Bitte etwas eintragen, z. B. „Auswärts“'); return; }
    const body = { date, slot, recipeId: mode === 'rezept' ? recipeId : null, title: mode === 'frei' ? title.trim() : '', eaters, guests, note };
    try {
      await api(meal ? 'PUT' : 'POST', meal ? `/api/meals/${meal.id}` : '/api/meals', body);
      onSaved();
    } catch (e) { fail(e); }
  }
  async function remove() {
    if (!meal) return;
    try { await api('DELETE', `/api/meals/${meal.id}`); } catch (e) { fail(e); return; }
    onSaved();
    // Versehentlich gelöscht? Mit „Rückgängig“ wird der Eintrag genauso neu angelegt
    const m = meal;
    say(`${m.title} entfernt`, () => api('POST', '/api/meals', {
      date: m.date, slot: m.slot, recipeId: m.recipeId, title: m.freeTitle, eaters: m.eaters, guests: m.guests, servings: m.servings, note: m.note,
    }).then(onSaved).catch(fail));
  }
  const toggle = (id: number) => setEaters(eaters.includes(id) ? eaters.filter((x) => x !== id) : [...eaters, id]);

  return (
    <Sheet title={`${dayLong(date)}, ${dateShort(date)}`} onClose={onClose} wide>
      <div class="form">
        <div class="seg">{(['frueh', 'mittag', 'abend'] as const).map((s) => <button class={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>{SLOT_LABEL[s]}</button>)}</div>

        <div class="field-label">Wer isst mit?</div>
        <div class="who">
          {persons.value.map((p) => (
            <button class={`who-btn ${eaters.includes(p.id) ? 'on' : ''}`} onClick={() => toggle(p.id)} aria-pressed={eaters.includes(p.id)}>
              <Avatar p={p} size={26} dim={!eaters.includes(p.id)} /> {p.name}
            </button>
          ))}
        </div>
        <div class="row">
          <span class="grow">Gäste</span>
          <Stepper value={guests} onChange={setGuests} min={0} max={30} />
        </div>
        <p class="muted small">Ergibt {String(portions).replace('.', ',')} {portions === 1 ? 'Portion' : 'Portionen'} für die Einkaufsliste.</p>

        <div class="seg">
          <button class={mode === 'rezept' ? 'on' : ''} onClick={() => setMode('rezept')}>Rezept</button>
          <button class={mode === 'frei' ? 'on' : ''} onClick={() => setMode('frei')}>Ohne Rezept</button>
        </div>

        {mode === 'frei' ? (
          <>
            <div class="chips">{FREE.map((f) => <button class={`chip ${title === f ? 'on' : ''}`} onClick={() => setTitle(f)}>{f}</button>)}</div>
            <input value={title} onInput={(e) => setTitle(e.currentTarget.value)} placeholder="z. B. Pizza bei Oma" />
          </>
        ) : chosen && !picking ? (
          <div class="chosen">
            <Thumb class="meal-thumb" src={img(chosen.image)} title={chosen.title} tags={chosen.tags} />
            <div class="grow"><b>{chosen.title}</b><div class="warns">{warnings(chosen, eaters).map((w) => <span class={`warn ${w.hard ? 'hard' : ''}`}>{w.text}</span>)}</div></div>
            <button class="btn small" onClick={() => setPicking(true)}>Ändern</button>
          </div>
        ) : (
          <div class="picker">
            <div class="search"><Icon name="search" size={18} /><input value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Rezept suchen" type="search" /></div>
            {recipes.value.length === 0 && <p class="muted">Noch keine Rezepte. Leg zuerst unter „Rezepte“ welche an.</p>}
            <div class="pick-list">
              {list.slice(0, 60).map(({ r }) => {
                const w = warnings(r, eaters);
                const fans = eaters.filter((id) => r.ratings.find((x) => x.personId === id)?.value === 1).map(personById);
                return (
                  <button class={`pick ${r.id === recipeId ? 'on' : ''}`} onClick={() => { setRecipeId(r.id); setPicking(false); }}>
                    <Thumb class="meal-thumb" src={img(r.image)} title={r.title} tags={r.tags} />
                    <div class="grow">
                      <b>{r.title}</b>
                      <div class="meta">{r.totalMin ? <span>{minutes(r.totalMin)}</span> : null}{fans.length > 0 && <span>{RATING[1]} {fans.map((p) => p!.name).join(', ')}</span>}</div>
                      {w.length > 0 && <div class="warns">{w.map((x) => <span class={`warn ${x.hard ? 'hard' : ''}`}>{x.text}</span>)}</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <label>Notiz<input value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="optional, z. B. „doppelt kochen für morgen“" /></label>
        <div class="row">
          {meal && <button class="btn ghost danger" onClick={remove}><Icon name="trash" size={18} /> Entfernen</button>}
          <span class="grow" />
          <button class="btn primary" onClick={save}>{meal ? 'Speichern' : 'Eintragen'}</button>
        </div>
      </div>
    </Sheet>
  );
}
