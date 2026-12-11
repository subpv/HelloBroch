import { useEffect, useMemo, useState } from 'preact/hooks';
import { api, img, waitJob, type Job, type PersonNeeds, type Recipe, type RecipeDraft, type RecipeSummary, type Rating } from '../api';
import { ai, back, fail, go, loadAi, loadPersons, loadRecipes, me, myPerson, pantryKeys, persons, personById, recipes, refresh, say, week } from '../state';
import { Avatar, Empty, Icon, RATING, RATING_TEXT, RatedAvatar, Sheet, Stepper, Thumb } from '../ui';
import { ago, minutes, shrinkImage, SLOT_LABEL, addDays, dayShort, dateShort, today, monday } from '../util';
import { fmtIngredient, parseIngredient, fmtAmount, unitLabel, nameKey } from '../shared/units';
import { badgesFor, conflicts, conflictText, kcalStr, portionStr } from '../food';
import { portionFor } from '../shared/needs';
import { joinList, matchWord, splitList } from '../shared/dislikes';

// ---------- Liste ----------
type Filter = 'alle' | 'allen' | 'passt' | 'unbewertet' | 'lange';

export function RecipesPage() {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('alle');
  const [tag, setTag] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  useEffect(() => { loadRecipes().catch(fail); }, [refresh.value]);

  const active = persons.value.filter((p) => p.active);
  const mine = me.value?.personId;
  const tags = useMemo(() => [...new Set(recipes.value.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b, 'de')), [recipes.value]);
  const list = recipes.value.filter((r) => {
    if (q && !(r.title.toLowerCase().includes(q.toLowerCase()) || r.ing.some((i) => i.includes(q.toLowerCase())))) return false;
    if (tag && !r.tags.includes(tag)) return false;
    if (filter === 'allen') return active.every((p) => (r.ratings.find((x) => x.personId === p.id)?.value ?? 0) >= 0) && r.ratings.some((x) => x.value === 1);
    if (filter === 'passt') return conflicts(r.ing, r.title, active.map((p) => p.id)).length === 0 && !active.some((p) => r.ratings.find((x) => x.personId === p.id)?.value === -1);
    if (filter === 'unbewertet') return !r.ratings.some((x) => x.personId === mine);
    if (filter === 'lange') return !r.lastCooked || r.lastCooked < addDays(today(), -28);
    return true;
  });

  return (
    <div class="page">
      <header class="page-head">
        <div class="grow">
          <p class="eyebrow">{greeting()}{myPerson.value ? `, ${myPerson.value.name}` : ''}!</p>
          <h1>Was kochen wir?</h1>
        </div>
        <div class="head-actions">
          <button class="btn ghost" onClick={() => setImportOpen(true)}><Icon name="link" size={18} /> <span class="hide-s">Import</span></button>
          <button class="btn primary" onClick={() => go('/rezept/neu')}><Icon name="plus" size={18} /> Neu</button>
        </div>
      </header>
      <div class="search"><Icon name="search" size={18} /><input value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Rezept oder Zutat suchen" type="search" /></div>
      <div class="chips scroll">
        {([['alle', 'Alle'], ['allen', 'Allen schmeckt’s'], ['passt', 'Passt für alle'], ['unbewertet', 'Von mir unbewertet'], ['lange', 'Lange nicht gekocht']] as [Filter, string][]).map(([k, l]) =>
          <button class={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
        {tags.map((t) => <button class={`chip tag ${tag === t ? 'on' : ''}`} onClick={() => setTag(tag === t ? null : t)}>#{t}</button>)}
      </div>
      {recipes.value.length === 0 ? (
        <Empty icon="book" title="Noch keine Rezepte">
          <p>Leg ein eigenes Rezept an, importiere eins per Link oder lade ein paar Beispielrezepte.</p>
          <div class="row center">
            <button class="btn primary" onClick={() => go('/rezept/neu')}>Rezept anlegen</button>
            <button class="btn" onClick={() => setImportOpen(true)}>Per Link importieren</button>
            <button class="btn ghost" onClick={() => api('POST', '/api/examples').then((r) => { say(`${r.added} Beispielrezepte geladen`); loadRecipes(); }).catch(fail)}>Beispiele laden</button>
          </div>
        </Empty>
      ) : list.length === 0 ? <p class="muted pad">Nichts gefunden.</p> : (
        <div class="grid">{list.map((r) => <RecipeCard r={r} />)}</div>
      )}
      {importOpen && <ImportSheet onClose={() => setImportOpen(false)} />}
    </div>
  );
}

const greeting = () => { const h = new Date().getHours(); return h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : 'Guten Abend'; };

function RecipeCard({ r }: { r: RecipeSummary }) {
  const badges = badgesFor(r);
  return (
    <a class="card recipe-card" href={`#/rezept/${r.id}`}>
      <div class="thumb-wrap">
        <Thumb src={img(r.image)} title={r.title} tags={r.tags} />
        {badges.length > 0 && <div class="badges">{badges.map((b) => <span class={`badge ${b.tone}`}>{b.label}</span>)}</div>}
      </div>
      <div class="card-body">
        <h3>{r.title}</h3>
        {r.subtitle && <p class="subtitle">{r.subtitle}</p>}
        <div class="card-foot">
          <div class="meta">
            {r.totalMin ? <span><Icon name="clock" size={14} /> {minutes(r.totalMin)}</span> : null}
            {r.kcal ? <span><Icon name="flame" size={14} /> {r.kcal} kcal</span> : null}
          </div>
          <RatingDots ratings={r.ratings} />
        </div>
        <CardWarn r={r} />
      </div>
    </a>
  );
}

/** Auf der Karte: für wen passt das Rezept nicht (Allergie, Ernährung, mag nicht) */
function CardWarn({ r }: { r: RecipeSummary }) {
  const cs = conflicts(r.ing, r.title, persons.value.filter((p) => p.active).map((p) => p.id));
  if (!cs.length) return null;
  const hard = cs.some((c) => c.kind !== 'mag-nicht');
  const who = [...new Set(cs.map((c) => c.person.name))];
  return <div class={`card-warn ${hard ? 'hard' : ''}`} title={cs.map((c) => conflictText(c)).join('\n')}>{hard ? '⚠️' : '✋'} nicht für {who.join(', ')}</div>;
}

/** Kleine Gesichter: wer mag es, wer nicht */
export function RatingDots({ ratings }: { ratings: Rating[] }) {
  if (!ratings.length) return <div class="rating-dots muted small">noch nicht bewertet</div>;
  return (
    <div class="rating-dots">
      {ratings.map((x) => { const p = personById(x.personId); return p ? <RatedAvatar p={p} value={x.value} /> : null; })}
    </div>
  );
}

/** Nach 🙅: „Was magst du daran nicht?“ – die angetippten Zutaten (oder ihre Gruppe, z. B. Feta → Käse) kommen auf die „mag nicht“-Liste */
function WhySheet({ recipe, personId, onClose }: { recipe: Recipe; personId: number; onClose: () => void }) {
  const p = personById(personId)!;
  const known = splitList(p.dislikes);
  // Vorschläge: Gruppe statt einzelner Sorte (Feta → Käse), ohne Doppelte und ohne Grundzutaten wie Salz oder Wasser
  const basics = /^(salz|pfeffer|wasser|öl|zucker|mehl|olivenöl|rapsöl|sonnenblumenöl|butter|brühe|gemüsebrühe)$/i;
  const opts = [...new Set(recipe.ingredients.map((i) => i.name).filter((n) => !basics.test(n)).map((n) => {
    return groupForName(n) ?? n;
  }))].filter((w) => !known.some((k) => k.toLowerCase() === w.toLowerCase() || matchWord(k, [w]).length));
  const [pick, setPick] = useState<string[]>([]);
  async function save() {
    if (pick.length) {
      try {
        await api('PUT', `/api/persons/${p.id}`, { ...p, dislikes: joinList([...known, ...pick]) });
        await loadPersons();
        say(`Gemerkt: ${p.name} mag nicht ${pick.join(', ')}`);
      } catch (e) { fail(e); return; }
    }
    onClose();
  }
  return (
    <Sheet title={`Was mag ${p.name} daran nicht?`} onClose={onClose}>
      <div class="form">
        <p class="muted small">Tipp an, was gar nicht geht. Dann warnt die App auch bei anderen Rezepten damit. Gruppen werden erkannt: „Käse“ gilt auch für Feta, Parmesan usw.</p>
        <div class="chips">
          {opts.map((w) => <button class={`chip ${pick.includes(w) ? 'on' : ''}`} onClick={() => setPick(pick.includes(w) ? pick.filter((x) => x !== w) : [...pick, w])}>{w}</button>)}
        </div>
        <div class="row">
          <button class="btn ghost" onClick={onClose}>Nur dieses Gericht</button>
          <span class="grow" />
          <button class="btn primary" onClick={save} disabled={!pick.length}>Merken</button>
        </div>
      </div>
    </Sheet>
  );
}
const groupForName = (n: string) => {
  // Nur echte Lebensmittelgruppen nehmen, die die Zutat enthalten (Feta → Käse), nicht Ernährungs-Gruppen wie Milch/Gluten
  for (const g of ['Käse', 'Pilze', 'Fisch', 'Meeresfrüchte', 'Nüsse', 'Zwiebeln', 'Oliven', 'Tomaten', 'Paprika', 'Kokos', 'Rosinen', 'scharf']) if (matchWord(g, [n]).length) return g;
  return null;
};

// ---------- Import per Link ----------
function ImportSheet({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(e: Event) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const d = await api<RecipeDraft>('POST', '/api/recipes/import', { url: url.trim() });
      sessionStorage.setItem('hb.draft', JSON.stringify(d));
      onClose();
      go('/rezept/neu?import=1');
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <Sheet title="Rezept per Link importieren" onClose={onClose}>
      <form onSubmit={run} class="form">
        <p class="muted">Link einer Rezeptseite einfügen (z. B. Chefkoch, Lecker, Kitchen Stories oder ein Foodblog). Du kannst alles vor dem Speichern noch ändern.</p>
        <input value={url} onInput={(e) => setUrl(e.currentTarget.value)} placeholder="https://…" inputMode="url" autoFocus required />
        {error && <p class="error">{error}</p>}
        <button class="btn primary big" disabled={busy}>{busy ? 'Wird gelesen …' : 'Importieren'}</button>
      </form>
    </Sheet>
  );
}

// ---------- Detail ----------
export function RecipePage({ id }: { id: number }) {
  const [r, setR] = useState<Recipe | null>(null);
  const [servings, setServings] = useState(0);
  const [planOpen, setPlanOpen] = useState(false);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [got, setGot] = useState<Set<number>>(new Set()); // Zutaten, die beim Kochen schon bereitliegen
  const [awake, setAwake] = useState(false);
  const [why, setWhy] = useState<number | null>(null); // Person, die gerade 🙅 gewählt hat: was mag sie daran nicht?
  const [needs, setNeeds] = useState<PersonNeeds[]>([]);
  const [estimating, setEstimating] = useState(false);
  const loadR = () => api<Recipe>('GET', `/api/recipes/${id}`).then((x) => { setR(x); setServings((s) => s || x.servings); }).catch(fail);
  useEffect(() => { loadR(); }, [id, refresh.value]);
  useEffect(() => { api<PersonNeeds[]>('GET', `/api/needs?from=${today()}&to=${today()}`).then(setNeeds).catch(() => {}); }, [refresh.value]);
  // Beim Kochen: Bildschirm bleibt an, solange das Rezept offen ist
  useEffect(() => {
    if (!awake) return;
    let lock: any = null;
    const take = () => (navigator as any).wakeLock?.request('screen').then((l: any) => (lock = l)).catch(() => { setAwake(false); say('Das Gerät erlaubt das leider nicht.'); });
    take();
    const again = () => { if (document.visibilityState === 'visible') take(); };
    document.addEventListener('visibilitychange', again);
    return () => { document.removeEventListener('visibilitychange', again); lock?.release?.(); };
  }, [awake]);
  if (!r) return <div class="page"><p class="muted pad">Lädt …</p></div>;
  const scale = servings / r.servings;
  // Wie viel isst heute Abend wer? (aus Bedarf und Sport, wenn bekannt)
  const auto = ai.value?.autoPortions ?? true;
  const eaters = persons.value.filter((p) => p.active);
  const shares = eaters.map((p) => {
    const n = needs.find((x) => x.personId === p.id)?.days[today()] ?? null;
    return { p, n, f: auto ? portionFor(n, 'abend', r.kcal, p.portion) : p.portion };
  });
  const forUs = shares.reduce((s, x) => s + x.f, 0);
  const smart = auto && shares.some((x) => x.n);
  const mainIng = r.ingredients.map((i, n) => ({ i, n })).filter(({ i }) => !pantryKeys.value.has(nameKey(i.name)));
  const pantryIng = r.ingredients.map((i, n) => ({ i, n })).filter(({ i }) => pantryKeys.value.has(nameKey(i.name)));
  async function estimate() {
    setEstimating(true);
    try {
      await waitJob(await api<Job>('POST', '/api/ai/nutrition', { ids: [id] }));
      await loadR(); loadRecipes().catch(() => {}); loadAi();
      say('Nährwerte geschätzt');
    } catch (e) { fail(e); } finally { setEstimating(false); }
  }
  const ingRow = ({ i, n }: { i: Recipe['ingredients'][number]; n: number }) => (
    <li class={got.has(n) ? 'done' : ''} onClick={() => { const x = new Set(got); x.has(n) ? x.delete(n) : x.add(n); setGot(x); }}>
      <span class="amt">{i.amount !== null ? `${fmtAmount(i.amount * scale, i.unit)} ${i.unit ? unitLabel(i.unit, i.amount * scale) : ''}` : ''}</span>
      <span>{i.name}{i.note ? <span class="muted"> ({i.note})</span> : null}{whoFor(i.name) && <span class="ing-who"> {whoFor(i.name)}</span>}</span>
    </li>
  );
  const names = r.ingredients.map((i) => i.name);
  const cs = conflicts(names, r.title, persons.value.filter((p) => p.active).map((p) => p.id));
  // Pro Zutat: wer verträgt/mag sie nicht → kleiner Hinweis hinter der Zutat
  const whoFor = (name: string) => [...new Set(cs.filter((c) => c.hits.includes(name)).map((c) => (c.kind === 'allergie' ? '⚠️ ' : '') + c.person.name))].join(', ');

  async function rate(personId: number, value: number | null) {
    const cur = r!.ratings.find((x) => x.personId === personId)?.value;
    const v = cur === value ? null : value;
    try {
      const { ratings } = await api('POST', `/api/recipes/${id}/rating`, { personId, value: v });
      setR({ ...r!, ratings });
      loadRecipes().catch(() => {});
      if (v === -1) setWhy(personId);
    } catch (e) { fail(e); }
  }
  async function remove() {
    if (!confirm(`„${r!.title}“ wirklich löschen?`)) return;
    await api('DELETE', `/api/recipes/${id}`).catch(fail);
    loadRecipes();
    go('/rezepte');
  }

  return (
    <div class="page recipe">
      <header class="page-head">
        <button class="icon-btn" onClick={() => back('/rezepte')} aria-label="Zurück"><Icon name="back" /></button>
        <div class="head-actions">
          <button class="icon-btn" onClick={() => go(`/rezept/${id}/bearbeiten`)} aria-label="Bearbeiten"><Icon name="edit" /></button>
          <button class="icon-btn" onClick={remove} aria-label="Löschen"><Icon name="trash" /></button>
        </div>
      </header>
      <div class="thumb-wrap hero-wrap">
        {r.image ? <img class="hero" src={img(r.image)} alt="" /> : <Thumb class="hero ph-hero" title={r.title} tags={r.tags} />}
        {badgesFor(r).length > 0 && <div class="badges">{badgesFor(r).map((b) => <span class={`badge ${b.tone}`}>{b.label}</span>)}</div>}
      </div>
      <div class="recipe-head">
        <h1 class="recipe-title">{r.title}</h1>
        {r.subtitle && <p class="subtitle big">{r.subtitle}</p>}
      </div>
      <div class="info-tiles">
        {r.totalMin ? <div class="info-tile"><Icon name="clock" size={20} /><b>{minutes(r.totalMin)}</b><span>Gesamtzeit</span></div> : null}
        {r.prepMin ? <div class="info-tile"><Icon name="edit" size={20} /><b>{minutes(r.prepMin)}</b><span>Arbeitszeit</span></div> : null}
        {r.kcal ? <div class="info-tile"><Icon name="flame" size={20} /><b>{r.kcal} kcal</b><span>pro Portion</span></div> : null}
        <div class="info-tile"><Icon name="users" size={20} /><b>{String(r.servings).replace('.', ',')}</b><span>{r.servings === 1 ? 'Portion' : 'Portionen'}</span></div>
      </div>
      {r.tags.length > 0 && <div class="chips">{r.tags.map((t) => <span class="chip tag static">#{t}</span>)}{r.lastCooked && <span class="chip static muted">{ago(r.lastCooked)}</span>}</div>}
      {r.description && r.description !== r.subtitle && <p class="desc">{r.description}</p>}
      <button class="btn primary big" onClick={() => setPlanOpen(true)}><Icon name="calendar" size={18} /> In den Wochenplan</button>

      {eaters.length > 0 && (
        <section class="section portion-box">
          <div class="section-head">
            <h2>{smart ? 'So viel für jeden' : 'Für euch'}</h2>
            {Math.abs(forUs - servings) > 0.01 && <button class="btn small" onClick={() => setServings(forUs)}>Zutaten für {portionStr(forUs)} {forUs === 1 ? 'Portion' : 'Portionen'}</button>}
          </div>
          <div class="portion-list">
            {shares.map(({ p, n, f }) => (
              <div class="portion-row" title={n?.why}>
                <Avatar p={p} size={28} />
                <span class="grow"><b>{p.name}</b>{n && <span class="muted small"> · Bedarf heute {kcalStr(n.kcal)}{n.sport ? ` (+${n.sport} Training)` : ''}</span>}</span>
                <span class="portion-val">{portionStr(f)}<small>{f === 1 ? ' Portion' : ' Port.'}</small></span>
              </div>
            ))}
          </div>
          <p class="muted small">{smart ? 'Als Abendessen gerechnet: etwa ein Drittel vom Tagesbedarf, mit dem Training aus Sport. Ändern unter Mehr → Haushalt.' : 'Feste Portionsgrößen. Mit Körperdaten oder Sport-Verbindung (Mehr → Haushalt) rechnet die App den Bedarf selbst aus.'}</p>
        </section>
      )}

      <section class="section nutri-box">
        <div class="section-head">
          <h2>Nährwerte <span class="muted small">pro Portion</span></h2>
          {ai.value?.ready && <button class="btn small ghost" onClick={estimate} disabled={estimating}><Icon name="sparkle" size={16} /> {estimating ? 'Claude rechnet …' : r.nutrition ? 'Neu schätzen' : 'Mit Claude schätzen'}</button>}
        </div>
        {r.nutrition || r.kcal ? (
          <div class="nutri">
            <div><b>{r.kcal ?? r.nutrition?.kcal}</b><span>kcal</span></div>
            <div><b>{r.nutrition?.protein ?? '–'}<small> g</small></b><span>Eiweiß</span></div>
            <div><b>{r.nutrition?.carbs ?? '–'}<small> g</small></b><span>Kohlenhydrate</span></div>
            <div><b>{r.nutrition?.fat ?? '–'}<small> g</small></b><span>Fett</span></div>
          </div>
        ) : <p class="muted small">{ai.value?.ready ? 'Noch keine Nährwerte. Claude kann sie aus den Zutaten schätzen.' : 'Noch keine Nährwerte. Trag die kcal beim Bearbeiten ein, oder richte Claude ein (Mehr → Claude).'}</p>}
        {(r.nutrition || r.kcal) && <p class="muted small">{r.kcalSource === 'claude' ? 'Von Claude aus den Zutaten geschätzt.' : r.kcalSource === 'rezept' ? 'kcal laut Rezept' + (r.nutrition ? ', der Rest von Claude geschätzt.' : '.') : r.kcalSource === 'hand' ? 'kcal von Hand eingetragen' + (r.nutrition ? ', der Rest von Claude geschätzt.' : '.') : ''}</p>}
      </section>

      {cs.length > 0 && (
        <div class="fit-box" role="note">
          {cs.map((c) => <div class={`fit ${c.kind}`}><Avatar p={c.person} size={22} /> <span>{conflictText(c)}</span></div>)}
        </div>
      )}

      <section class="section">
        <h2>Wer mag’s?</h2>
        <div class="ratings">
          {persons.value.map((p) => {
            const v = r.ratings.find((x) => x.personId === p.id)?.value;
            return (
              <div class="rating-row">
                <Avatar p={p} /> <span class="grow">{p.name}{p.id === me.value?.personId ? ' (ich)' : ''}</span>
                {[1, 0, -1].map((val) => <button class={`rate-btn ${v === val ? 'on' : ''}`} onClick={() => rate(p.id, val)} title={RATING_TEXT[val]} aria-pressed={v === val}>{RATING[val]}</button>)}
              </div>
            );
          })}
        </div>
      </section>

      <div class="recipe-cols">
      <section class="section">
        <div class="section-head"><h2>Zutaten</h2><Stepper value={servings} onChange={setServings} min={1} max={30} label={servings === 1 ? 'Portion' : 'Portionen'} /></div>
        <ul class="ingredients">{mainIng.map(ingRow)}</ul>
        {pantryIng.length > 0 && <>
          <h3 class="sub-head">Aus deinem Vorrat</h3>
          <ul class="ingredients pantry">{pantryIng.map(ingRow)}</ul>
        </>}
      </section>

      {r.steps.length > 0 && (
        <section class="section">
          <div class="section-head">
            <h2>Zubereitung</h2>
            {'wakeLock' in navigator && <button class={`btn small ${awake ? 'on' : ''}`} onClick={() => setAwake(!awake)} aria-pressed={awake}><Icon name="sun" size={16} /> {awake ? 'Bildschirm bleibt an' : 'Bildschirm anlassen'}</button>}
          </div>
          <p class="muted small">Tippe auf einen Schritt, wenn er erledigt ist.</p>
          <ol class="steps">
            {r.steps.map((s, i) => <li class={done.has(i) ? 'done' : ''} onClick={() => { const n = new Set(done); n.has(i) ? n.delete(i) : n.add(i); setDone(n); }}><span class="step-no">{i + 1}</span><p>{s}</p></li>)}
          </ol>
        </section>
      )}
      </div>
      {r.sourceUrl && <p class="muted small">Quelle: <a href={r.sourceUrl} target="_blank" rel="noreferrer">{new URL(r.sourceUrl).hostname}</a></p>}
      {planOpen && <PlanSheet recipe={r} onClose={() => setPlanOpen(false)} />}
      {why !== null && personById(why) && <WhySheet recipe={r} personId={why} onClose={() => setWhy(null)} />}
    </div>
  );
}

/** Rezept schnell auf einen Tag legen */
function PlanSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const start = monday(today()) === week.value ? today() : week.value;
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const [date, setDate] = useState(days[0]);
  const [slot, setSlot] = useState<'frueh' | 'mittag' | 'abend'>('abend');
  async function save() {
    try {
      await api('POST', '/api/meals', { date, slot, recipeId: recipe.id });
      say(`${recipe.title}: ${dayShort(date)} ${dateShort(date)}, ${SLOT_LABEL[slot]}`);
      week.value = monday(date);
      onClose();
    } catch (e) { fail(e); }
  }
  return (
    <Sheet title="In den Wochenplan" onClose={onClose}>
      <div class="form">
        <div class="day-pick">{days.map((d) => <button class={`day-btn ${d === date ? 'on' : ''}`} onClick={() => setDate(d)}><b>{dayShort(d)}</b><span>{dateShort(d)}</span></button>)}</div>
        <div class="seg">{(['frueh', 'mittag', 'abend'] as const).map((s) => <button class={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>{SLOT_LABEL[s]}</button>)}</div>
        <p class="muted small">Es essen alle mit, die normalerweise mitessen. Im Wochenplan kannst du Personen abwählen oder Gäste dazunehmen.</p>
        <button class="btn primary big" onClick={save}>Eintragen</button>
      </div>
    </Sheet>
  );
}

// ---------- Anlegen / Bearbeiten ----------
/** Schritte trennen: an Leerzeilen; gibt es keine, ist jede Zeile ein Schritt. "1." / "2)" am Anfang fällt weg. */
export function splitSteps(text: string) {
  const parts = /\n\s*\n/.test(text) ? text.split(/\n\s*\n/) : text.split('\n');
  return parts.map((s) => s.replace(/^\s*(schritt\s*)?\d+\s*[.):]\s*/i, '').replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
}

const ingToLine = (i: Recipe['ingredients'][number]) => fmtIngredient(i);

export function RecipeEditPage({ id }: { id: number | null }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [servings, setServings] = useState(4);
  const [prepMin, setPrepMin] = useState('');
  const [totalMin, setTotalMin] = useState('');
  const [kcal, setKcal] = useState('');
  const [tags, setTags] = useState('');
  const [ingText, setIngText] = useState('');
  const [stepText, setStepText] = useState('');
  const [image, setImage] = useState<string | null>(null);      // vorhandenes Bild
  const [imageUrl, setImageUrl] = useState<string | null>(null); // Bild vom Import
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(id === null);

  useEffect(() => {
    if (id !== null) {
      api<Recipe>('GET', `/api/recipes/${id}`).then((r) => {
        setTitle(r.title); setDescription(r.description); setServings(r.servings); setPrepMin(r.prepMin ? String(r.prepMin) : '');
        setTotalMin(r.totalMin ? String(r.totalMin) : ''); setKcal(r.kcal ? String(r.kcal) : ''); setTags(r.tags.join(', '));
        setIngText(r.ingredients.map(ingToLine).join('\n')); setStepText(r.steps.join('\n\n')); setImage(r.image); setSourceUrl(r.sourceUrl ?? '');
        setLoaded(true);
      }).catch(fail);
    } else if (location.hash.includes('import=1')) {
      const d: RecipeDraft | null = JSON.parse(sessionStorage.getItem('hb.draft') ?? 'null');
      if (d) {
        setTitle(d.title); setDescription(d.description); setServings(d.servings); setPrepMin(d.prep_min ? String(d.prep_min) : '');
        setTotalMin(d.total_min ? String(d.total_min) : ''); setKcal(d.kcal ? String(d.kcal) : ''); setTags(d.tags.join(', '));
        setIngText(d.ingredients.map(ingToLine).join('\n')); setStepText(d.steps.join('\n\n')); setImageUrl(d.imageUrl); setSourceUrl(d.source_url);
      }
    }
  }, [id]);

  const parsed = ingText.split('\n').map((l) => l.trim()).filter(Boolean).map(parseIngredient);
  const preview = file ? URL.createObjectURL(file) : imageUrl ?? img(image);

  async function save(e: Event) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        title, description, servings, prepMin: prepMin || null, totalMin: totalMin || null, kcal: kcal || null,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean), ingredients: parsed,
        steps: splitSteps(stepText),
        sourceUrl, imageUrl: !file && imageUrl ? imageUrl : undefined,
      };
      const r = await api<Recipe>(id === null ? 'POST' : 'PUT', id === null ? '/api/recipes' : `/api/recipes/${id}`, body);
      if (file) await api('PUT', `/api/recipes/${r.id}/image`, await shrinkImage(file)).catch(() => say('Das Bild konnte nicht gespeichert werden.'));
      sessionStorage.removeItem('hb.draft');
      await loadRecipes().catch(() => {});
      say('Gespeichert');
      if (id === null) location.replace(`#/rezept/${r.id}`); else back(`/rezept/${r.id}`);
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  if (!loaded) return <div class="page"><p class="muted pad">Lädt …</p></div>;
  return (
    <form class="page form edit" onSubmit={save}>
      <header class="page-head sticky">
        <button type="button" class="icon-btn" onClick={() => back('/rezepte')} aria-label="Zurück"><Icon name="back" /></button>
        <h1 class="h-small">{id === null ? 'Neues Rezept' : 'Rezept bearbeiten'}</h1>
        <button class="btn primary" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
      </header>
      <label class="photo">
        {preview ? <img src={preview} alt="" /> : <span><Icon name="camera" size={32} /><br />Foto hinzufügen</span>}
        <input type="file" accept="image/*" onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)} hidden />
      </label>
      <label>Titel<input value={title} onInput={(e) => setTitle(e.currentTarget.value)} required placeholder="z. B. Omas Gulasch" /></label>
      <label>Beschreibung<textarea value={description} onInput={(e) => setDescription(e.currentTarget.value)} rows={2} placeholder="Optional" /></label>
      <div class="field-grid">
        <label>Portionen<span class="field"><Stepper value={servings} onChange={setServings} min={1} max={30} /></span></label>
        <label>Arbeitszeit (Min.)<input inputMode="numeric" value={prepMin} onInput={(e) => setPrepMin(e.currentTarget.value.replace(/\D/g, ''))} /></label>
        <label>Gesamtzeit (Min.)<input inputMode="numeric" value={totalMin} onInput={(e) => setTotalMin(e.currentTarget.value.replace(/\D/g, ''))} /></label>
        <label>kcal pro Portion<input inputMode="numeric" value={kcal} onInput={(e) => setKcal(e.currentTarget.value.replace(/\D/g, ''))} placeholder="optional" /></label>
      </div>
      <label>Schlagwörter<input value={tags} onInput={(e) => setTags(e.currentTarget.value)} placeholder="vegetarisch, schnell, Kinder" /></label>
      <label>Zutaten <span class="muted small">– eine pro Zeile, für {servings} {servings === 1 ? 'Portion' : 'Portionen'}, z. B. „200 g Mehl“, „1 ½ EL Olivenöl“, „2 Zehen Knoblauch“</span>
        <textarea value={ingText} onInput={(e) => setIngText(e.currentTarget.value)} rows={Math.max(6, parsed.length + 1)} placeholder={'500 g Spaghetti\n1 Dose Tomaten (stückig)\n2 Zehen Knoblauch\nSalz und Pfeffer'} />
      </label>
      {parsed.length > 0 && (
        <div class="parsed">
          <div class="muted small">So versteht die App deine Zutaten:</div>
          {parsed.map((i) => <div class="parsed-row"><span class="amt">{i.amount !== null ? fmtAmount(i.amount, i.unit) : '–'}</span><span class="unit">{i.unit ? unitLabel(i.unit, i.amount) : ''}</span><b>{i.name}</b>{i.note && <span class="muted"> ({i.note})</span>}</div>)}
        </div>
      )}
      <label>Zubereitung <span class="muted small">– ein Schritt pro Zeile (oder Absätze mit Leerzeile dazwischen)</span>
        <textarea value={stepText} onInput={(e) => setStepText(e.currentTarget.value)} rows={10} />
      </label>
      <label>Quelle (Link)<input value={sourceUrl} onInput={(e) => setSourceUrl(e.currentTarget.value)} inputMode="url" placeholder="optional" /></label>
      {id !== null && image && <button type="button" class="btn ghost" onClick={() => api('DELETE', `/api/recipes/${id}/image`).then(() => { setImage(null); say('Foto entfernt'); })}>Foto entfernen</button>}
    </form>
  );
}
