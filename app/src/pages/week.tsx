import { useEffect, useRef, useState } from 'preact/hooks';
import { api, img, waitJob, type Job, type Meal, type PersonNeeds, type RecipeSummary, type Slot, type Suggestion } from '../api';
import { ai, fail, go, loadAi, loadRecipes, persons, personById, recipes, refresh, say, week } from '../state';
import { Avatar, Icon, RATING, Sheet, Stepper, Thumb } from '../ui';
import { conflicts, conflictText, kcalStr, portionStr } from '../food';
import { portionFor } from '../shared/needs';
import { addDays, dateShort, dayLong, monday, SLOT_LABEL, today, weekLabel, minutes } from '../util';

export function WeekPage() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [edit, setEdit] = useState<{ meal?: Meal; date: string } | null>(null);
  const [needs, setNeeds] = useState<PersonNeeds[]>([]);
  const [planOpen, setPlanOpen] = useState(false);
  const mon = week.value;
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const load = () => {
    api<Meal[]>('GET', `/api/meals?from=${mon}&to=${addDays(mon, 6)}`).then(setMeals).catch(fail);
    api<PersonNeeds[]>('GET', `/api/needs?from=${mon}&to=${addDays(mon, 6)}`).then(setNeeds).catch(() => {});
  };
  useEffect(() => { load(); loadRecipes().catch(() => {}); loadAi(); }, [mon, refresh.value]);
  const dinners = meals.filter((m) => m.recipeId).length;
  const t = today();
  const openDays = days.filter((d) => d >= t && !meals.some((m) => m.date === d)).length;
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
      <section class="box-hero">
        <div class="box-hero-text">
          <p class="eyebrow">{weekLabel(mon)}</p>
          <h2>{dinners ? `${dinners} ${dinners === 1 ? 'Gericht' : 'Gerichte'} diese Woche` : 'Noch nichts geplant'}</h2>
          <p>{new Set(meals.map((m) => m.date)).size} von 7 Tagen geplant{openDays ? ` · ${openDays} ${openDays === 1 ? 'Tag ist' : 'Tage sind'} noch frei` : ''}</p>
        </div>
        <div class="box-hero-actions">
          {ai.value?.mode !== 'off' && ai.value && <button class="btn hero-btn" onClick={() => setPlanOpen(true)}><Icon name="sparkle" size={18} /> Mit Claude planen</button>}
          <button class="btn hero-ghost" onClick={() => go('/einkauf')}><Icon name="cart" size={18} /> Einkaufsliste</button>
        </div>
      </section>
      <NeedsStrip needs={needs} date={days.includes(t) ? t : mon} />
      <div class="days">
        {days.map((d) => {
          const dm = meals.filter((m) => m.date === d);
          return (
            <section class={`day ${d === t ? 'today' : ''} ${d < t ? 'past' : ''}`}>
              <div class="day-head">
                <h3>{dayLong(d)} <span class="muted">{dateShort(d)}</span>{d === t && <span class="today-tag">Heute</span>}<Training needs={needs} date={d} /></h3>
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
      {planOpen && <ClaudePlanSheet mon={mon} onClose={() => setPlanOpen(false)} onSaved={() => { setPlanOpen(false); load(); }} />}
      {edit && <MealSheet needs={needs} date={edit.date} meal={edit.meal} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function MealRow({ m, onClick }: { m: Meal; onClick: () => void }) {
  const eaters = m.eaters.map(personById).filter(Boolean);
  const missing = persons.value.filter((p) => p.active && !m.eaters.includes(p.id));
  const rs = m.recipeId ? recipes.value.find((x) => x.id === m.recipeId) : null;
  const warn = rs ? warnings(rs, m.eaters).map((w) => w.text) : [];
  return (
    <button class={`meal ${m.recipeId ? '' : 'free'}`} onClick={onClick}>
      <Thumb class="meal-thumb" src={img(m.image)} title={m.title} />
      <div class="meal-body">
        <div class="meal-slot">{SLOT_LABEL[m.slot]}</div>
        <div class="meal-title">{m.title}</div>
        <div class="meal-who">
          {eaters.map((p) => <span class="who-portion"><Avatar p={p!} size={20} />{m.recipeId && m.portions[p!.id] !== undefined && m.portions[p!.id] !== 1 && <small>{portionStr(m.portions[p!.id])}</small>}</span>)}
          {m.guests > 0 && <span class="guest">+{m.guests} {m.guests === 1 ? 'Gast' : 'Gäste'}</span>}
          {missing.length > 0 && <span class="muted small">ohne {missing.map((p) => p.name).join(', ')}</span>}
          {m.kcal ? <span class="muted small meal-kcal">{m.kcal} kcal/Port.</span> : null}
        </div>
        {m.note && <div class="muted small">{m.note}</div>}
        {warn.length > 0 && <div class="meal-warn">{warn[0]}{warn.length > 1 ? ` · +${warn.length - 1}` : ''}</div>}
      </div>
    </button>
  );
}

const FREE = ['Auswärts', 'Reste', 'Bestellen', 'Brotzeit', 'Fällt aus'];

/** Warnungen für ein Rezept bei diesen Mitessern: Allergien, Ernährung, mag nicht, 🙅-Bewertung */
function warnings(r: RecipeSummary, eaters: number[]) {
  const out = conflicts(r.ing, r.title, eaters).map((c) => ({ text: conflictText(c, false), hard: c.kind !== 'mag-nicht' }));
  for (const id of eaters) {
    const p = personById(id);
    if (p && r.ratings.find((x) => x.personId === id)?.value === -1) out.push({ text: `${RATING[-1]} ${p.name}`, hard: false });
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

function MealSheet({ date, meal, needs, onClose, onSaved }: { date: string; meal?: Meal; needs: PersonNeeds[]; onClose: () => void; onSaved: () => void }) {
  const [slot, setSlot] = useState<Slot>(meal?.slot ?? 'abend');
  const [recipeId, setRecipeId] = useState<number | null>(meal?.recipeId ?? null);
  const [title, setTitle] = useState(meal?.freeTitle ?? '');
  const [eaters, setEaters] = useState<number[]>(meal?.eaters ?? persons.value.filter((p) => p.active).map((p) => p.id));
  const [guests, setGuests] = useState(meal?.guests ?? 0);
  const [note, setNote] = useState(meal?.note ?? '');
  const [mode, setMode] = useState<'rezept' | 'frei'>(meal && !meal.recipeId ? 'frei' : 'rezept');
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState(!meal);

  const chosen = recipes.value.find((r) => r.id === recipeId);
  const auto = ai.value?.autoPortions ?? true;
  const each = eaters.map((id) => {
    const p = personById(id);
    const n = needs.find((x) => x.personId === id)?.days[date] ?? null;
    return { id, f: auto ? portionFor(n, slot, chosen?.kcal ?? null, p?.portion ?? 1) : p?.portion ?? 1 };
  });
  const portions = each.reduce((s, x) => s + x.f, 0) + guests;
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
        <p class="muted small">Ergibt {portionStr(portions)} {portions === 1 ? 'Portion' : 'Portionen'} für die Einkaufsliste{each.some((x) => x.f !== 1) ? `: ${each.map((x) => `${personById(x.id)?.name} ${portionStr(x.f)}`).join(', ')}${guests ? `, Gäste ${guests}` : ''}` : ''}.</p>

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

/** Oben in der Woche: wie viel braucht wer heute (mit Training aus Sport) */
function NeedsStrip({ needs, date }: { needs: PersonNeeds[]; date: string }) {
  const rows = persons.value.filter((p) => p.active).map((p) => ({ p, n: needs.find((x) => x.personId === p.id)?.days[date] ?? null })).filter((x) => x.n);
  if (!rows.length) return null;
  return (
    <div class="needs-strip" aria-label="Tagesbedarf">
      <span class="needs-label">{date === today() ? 'Heute' : dayLong(date)}</span>
      {rows.map(({ p, n }) => (
        <span class="need-chip" title={n!.why}>
          <Avatar p={p} size={22} />
          <span><b>{kcalStr(n!.kcal)}</b>{n!.sport ? <small> · {n!.activities.length ? '🏃' : '📅'} +{n!.sport}</small> : null}</span>
        </span>
      ))}
    </div>
  );
}

/** Kleines Sport-Zeichen am Tag: wer trainiert (erledigt oder geplant) */
function Training({ needs, date }: { needs: PersonNeeds[]; date: string }) {
  const who = needs.map((x) => ({ p: personById(x.personId), d: x.days[date] })).filter((x) => x.p && x.d && (x.d.activities.length || x.d.planned.length));
  if (!who.length) return null;
  const txt = who.map((x) => `${x.p!.name}: ${[...x.d!.activities, ...x.d!.planned].map((a) => `${a.title || a.sport}${a.minutes ? ` ${a.minutes} min` : ''}`).join(', ')}`).join('\n');
  return <span class="train-tag" title={txt}>🏃 {who.map((x) => x.p!.name).join(', ')}</span>;
}

const WISHES = ['Unter der Woche schnell', 'Mehr Gemüse', 'Einmal Fisch', 'Kinderfreundlich', 'Eiweißreich', 'Neues ausprobieren'];

/** Claude schlägt die freien Tage vor; man wählt aus und übernimmt */
function ClaudePlanSheet({ mon, onClose, onSaved }: { mon: string; onClose: () => void; onSaved: () => void }) {
  const t = today();
  const [slots, setSlots] = useState<Slot[]>(['abend']);
  const [wishes, setWishes] = useState<string[]>([]);
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(0);
  const [res, setRes] = useState<{ meals: Suggestion[]; summary: string } | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const from = mon < t ? t : mon, to = addDays(mon, 6);
  const st = ai.value;

  async function run() {
    setBusy(true); setError(''); setRes(null); setSecs(0);
    try {
      const job = await api<Job<{ meals: Suggestion[]; summary: string }>>('POST', '/api/ai/week', { from, to, slots, wish: [...wishes, wish.trim()].filter(Boolean).join('; ') });
      const r = await waitJob(job, setSecs);
      setRes(r); setSkip(new Set());
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); loadAi(); }
  }
  async function take() {
    if (!res) return;
    const pick = res.meals.filter((m) => !skip.has(m.date + m.slot));
    try {
      for (const m of pick) await api('POST', '/api/meals', { date: m.date, slot: m.slot, recipeId: m.recipeId });
      say(`${pick.length} ${pick.length === 1 ? 'Gericht' : 'Gerichte'} eingeplant`);
      onSaved();
    } catch (e) { fail(e); }
  }
  const key = (m: Suggestion) => m.date + m.slot;

  return (
    <Sheet title="Woche mit Claude planen" onClose={onClose} wide>
      <div class="form">
        {st && !st.ready && <div class="fit-box">{st.mode === 'off' ? 'Claude ist auf dem Server noch nicht eingerichtet (siehe Mehr → Claude).' : st.limitedUntil ? `Claude-Limit erreicht. Wieder frei ab ${new Date(st.limitedUntil).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}.` : 'Claude ist gerade nicht bereit.'}</div>}
        {!res && !busy && <>
          <p class="muted">Claude füllt die freien Tage von {dayLong(from)} bis {dayLong(to)} mit euren Rezepten. Dabei zählen Bewertungen, Abneigungen, Allergien, was ihr zuletzt gegessen habt und das Training aus Sport. Wie viel jeder bekommt, rechnet die App aus.</p>
          <div class="field-label">Welche Mahlzeiten?</div>
          <div class="chips">{(['frueh', 'mittag', 'abend'] as const).map((s) => <button class={`chip ${slots.includes(s) ? 'on' : ''}`} onClick={() => setSlots(slots.includes(s) ? slots.filter((x) => x !== s) : [...slots, s])}>{SLOT_LABEL[s]}</button>)}</div>
          <div class="field-label">Wünsche <span class="muted small">(optional)</span></div>
          <div class="chips">{WISHES.map((w) => <button class={`chip ${wishes.includes(w) ? 'on' : ''}`} onClick={() => setWishes(wishes.includes(w) ? wishes.filter((x) => x !== w) : [...wishes, w])}>{w}</button>)}</div>
          <input value={wish} onInput={(e) => setWish(e.currentTarget.value)} placeholder="z. B. Freitag Pizza-Abend, Mittwoch wenig Zeit" />
          {error && <p class="error">{error}</p>}
          <button class="btn primary big" onClick={run} disabled={!slots.length || (st ? !st.ready : false)}><Icon name="sparkle" size={18} /> Vorschlag holen</button>
        </>}
        {busy && (
          <div class="ai-wait" role="status">
            <div class="ai-orb" aria-hidden="true"><Icon name="sparkle" size={28} /></div>
            <b>Claude plant eure Woche …</b>
            <span class="muted small">{secs < 20 ? 'Rezepte, Bewertungen und Trainings werden angeschaut.' : secs < 60 ? 'Gleich fertig. Das dauert meist unter einer Minute.' : 'Dauert heute etwas länger …'} {secs ? `(${secs} s)` : ''}</span>
          </div>
        )}
        {res && <>
          {res.summary && <p class="ai-summary"><Icon name="sparkle" size={16} /> {res.summary}</p>}
          {res.meals.length === 0 ? <p class="muted">Keine Vorschläge: es ist schon alles geplant, oder es fehlen passende Rezepte.</p> : (
            <div class="suggest-list">
              {res.meals.map((m) => {
                const r = recipes.value.find((x) => x.id === m.recipeId);
                const off = skip.has(key(m));
                return (
                  <button class={`suggest ${off ? 'off' : ''}`} onClick={() => { const n = new Set(skip); n.has(key(m)) ? n.delete(key(m)) : n.add(key(m)); setSkip(n); }} aria-pressed={!off}>
                    <span class={`check ${off ? '' : 'on'}`} aria-hidden="true">{!off && <Icon name="check" size={16} />}</span>
                    <Thumb class="meal-thumb" src={img(r?.image)} title={m.title} tags={r?.tags} />
                    <span class="grow">
                      <span class="meal-slot">{dayLong(m.date)} · {SLOT_LABEL[m.slot]}</span>
                      <b>{m.title}</b>
                      <span class="muted small">{m.reason}</span>
                      <span class="suggest-portions">{Object.entries(m.portions).map(([id, f]) => { const p = personById(+id); return p ? <span><Avatar p={p} size={16} /> {portionStr(f)}</span> : null; })}{m.kcal ? <span class="muted">{m.kcal} kcal/Port.</span> : null}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div class="row">
            <button class="btn ghost" onClick={run}><Icon name="refresh" size={16} /> Neu vorschlagen</button>
            <span class="grow" />
            <button class="btn primary" onClick={take} disabled={!res.meals.length || res.meals.every((m) => skip.has(key(m)))}>Übernehmen ({res.meals.filter((m) => !skip.has(key(m))).length})</button>
          </div>
        </>}
      </div>
    </Sheet>
  );
}
