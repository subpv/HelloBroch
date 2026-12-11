import { useEffect, useState } from 'preact/hooks';
import { api, isAndroid, session, setSession, waitJob, type Job, type Person, type PersonNeeds, type User } from '../api';
import { ai, fail, loadAi, loadPantry as reloadPantryKeys, loadPersons, loadRecipes, me, persons, refresh, say } from '../state';
import { kcalStr } from '../food';
import { today } from '../util';
import { Avatar, Icon, Sheet, Stepper, TagInput } from '../ui';
import { COMMON_ALLERGIES, COMMON_DISLIKES, joinList, splitList } from '../shared/dislikes';
import { portionLabel } from '../util';
import { APP_VERSION, checkForUpdate } from '../update';
import { setTheme, theme, type Theme } from '../theme';

const COLORS = ['#e8833a', '#3a9be8', '#5bb974', '#c25bd6', '#e85a5a', '#d6b13a', '#3ac2b8', '#8a7ce8'];

export function MorePage() {
  const [editPerson, setEditPerson] = useState<Person | 'new' | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [newUser, setNewUser] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pantry, setPantry] = useState<{ key: string; name: string }[]>([]);
  const [pantryName, setPantryName] = useState('');
  const isAdmin = !!me.value?.isAdmin;
  const loadUsers = () => isAdmin && api<User[]>('GET', '/api/users').then(setUsers).catch(fail);
  const loadPantry = () => api('GET', '/api/pantry').then(setPantry).catch(fail);
  const [needs, setNeeds] = useState<PersonNeeds[]>([]);
  useEffect(() => {
    loadPersons().catch(fail); loadPantry(); loadUsers(); loadAi();
    api<PersonNeeds[]>('GET', `/api/needs?from=${today()}&to=${today()}`).then(setNeeds).catch(() => {});
  }, [isAdmin, refresh.value]);
  const needToday = (id: number) => needs.find((x) => x.personId === id)?.days[today()] ?? null;

  async function logout() {
    await api('POST', '/api/auth/logout').catch(() => {});
    setSession(null);
    if (!isAndroid()) location.hash = '';
  }
  async function update() {
    const r = await checkForUpdate(true);
    say(r === 'latest' ? 'Du hast die neueste Version.' : r === 'newer' ? 'Neue Version gefunden.' : r === 'unsupported' ? 'Updates kommen hier automatisch mit dem Server.' : 'Konnte nicht nachsehen.');
  }

  return (
    <div class="page more">
      <header class="page-head"><h1>Mehr</h1></header>

      <section class="section">
        <div class="section-head"><h2>Haushalt</h2><button class="btn small" onClick={() => setEditPerson('new')}><Icon name="plus" size={16} /> Person</button></div>
        <p class="muted small">Alle, für die gekocht wird. Kinder ohne eigenes Handy brauchen kein Konto: du kannst für sie mitbewerten.</p>
        <div class="list">
          {persons.value.map((p) => (
            <button class="list-row" onClick={() => setEditPerson(p)}>
              <Avatar p={p} size={36} />
              <span class="grow"><b>{p.name}</b>{p.id === me.value?.personId && ' (ich)'}<br /><span class="muted small">{needToday(p.id) ? `${kcalStr(needToday(p.id)!.kcal)} heute` : portionLabel(p.portion)}{p.sport && <span class={`sport-pill ${p.sport.error ? 'err' : ''}`}>{p.sport.error ? 'Sport: Fehler' : 'Sport'}</span>}{!p.active && ' · isst meist nicht mit'}{p.username ? ` · Konto „${p.username}“` : ''}{p.allergies ? ` · ⚠️ ${p.allergies}` : ''}{p.diet ? ` · ${p.diet}` : ''}{p.dislikes ? <><br />mag nicht: {p.dislikes}</> : null}</span></span>
              <Icon name="next" size={18} />
            </button>
          ))}
        </div>
      </section>

      {isAdmin && (
        <section class="section">
          <div class="section-head"><h2>Konten</h2><button class="btn small" onClick={() => setNewUser(true)}><Icon name="plus" size={16} /> Konto</button></div>
          <p class="muted small">Damit sich die Familie auf dem eigenen Handy anmelden und Essen bewerten kann.</p>
          <div class="list">
            {users.map((u) => (
              <div class="list-row">
                <Icon name="key" size={18} />
                <span class="grow"><b>{u.username}</b>{u.isAdmin && <span class="muted small"> · Admin</span>}<br /><span class="muted small">{u.name}</span></span>
                <button class="btn small ghost" onClick={async () => {
                  const pw = prompt(`Neues Passwort für ${u.username} (mind. 6 Zeichen):`);
                  if (pw) api('POST', `/api/users/${u.id}/password`, { password: pw }).then(() => say('Passwort geändert')).catch(fail);
                }}>Passwort</button>
                {u.id !== me.value?.id && <button class="icon-btn small" aria-label="Konto löschen" onClick={async () => {
                  if (confirm(`Konto „${u.username}“ löschen? Die Person und ihre Bewertungen bleiben erhalten.`)) await api('DELETE', `/api/users/${u.id}`).then(() => { loadUsers(); loadPersons(); }).catch(fail);
                }}><Icon name="trash" size={16} /></button>}
                {u.id === me.value?.id && <span class="icon-btn-space" aria-hidden="true" />}
              </div>
            ))}
          </div>
        </section>
      )}

      <ClaudeSection />

      <section class="section">
        <h2>Vorrat</h2>
        <p class="muted small">Was du immer im Haus hast. Kommt nicht auf die Einkaufsliste, sondern nur unter „Hast du das noch?“.</p>
        <div class="chips">
          {pantry.map((p) => <span class="chip static">{p.name}<button class="chip-x" aria-label={`${p.name} entfernen`} onClick={() => api('DELETE', `/api/pantry/${encodeURIComponent(p.key)}`).then(loadPantry)}>×</button></span>)}
        </div>
        <form class="add-row" onSubmit={(e) => { e.preventDefault(); if (pantryName.trim()) api('POST', '/api/pantry', { name: pantryName.trim() }).then(() => { setPantryName(''); loadPantry(); reloadPantryKeys(); }).catch(fail); }}>
          <input value={pantryName} onInput={(e) => setPantryName(e.currentTarget.value)} placeholder="z. B. Mehl, Reis, Sojasauce" />
          <button class="btn primary" aria-label="Hinzufügen"><Icon name="plus" size={18} /></button>
        </form>
      </section>

      <section class="section">
        <h2>App</h2>
        <div class="field-label">Darstellung</div>
        <div class="seg">
          {([['auto', 'Automatisch'], ['dark', 'Dunkel'], ['light', 'Hell']] as [Theme, string][]).map(([k, l]) =>
            <button class={theme.value === k ? 'on' : ''} onClick={() => setTheme(k)}>{l}</button>)}
        </div>
        <div class="list">
          <button class="list-row" onClick={() => api('POST', '/api/examples').then((r) => { say(r.added ? `${r.added} Beispielrezepte geladen` : 'Die Beispielrezepte sind schon da'); loadRecipes(); }).catch(fail)}><Icon name="sparkle" size={18} /><span class="grow">Beispielrezepte laden</span></button>
          <button class="list-row" onClick={() => setPwOpen(true)}><Icon name="key" size={18} /><span class="grow">Passwort ändern</span></button>
          <button class="list-row" onClick={update}><Icon name="download" size={18} /><span class="grow">Nach Update suchen<br /><span class="muted small">App {APP_VERSION} · Server {me.value?.version ?? '…'}</span></span></button>
          <button class="list-row" onClick={logout}><Icon name="logout" size={18} /><span class="grow">Abmelden<br /><span class="muted small">{me.value?.username} · {session.value?.serverUrl}</span></span></button>
        </div>
      </section>

      {editPerson && <PersonSheet p={editPerson === 'new' ? null : editPerson} onClose={() => setEditPerson(null)} />}
      {newUser && <UserSheet onClose={() => { setNewUser(false); loadUsers(); loadPersons(); }} />}
      {pwOpen && <PasswordSheet onClose={() => setPwOpen(false)} />}
    </div>
  );
}

function PersonSheet({ p, onClose }: { p: Person | null; onClose: () => void }) {
  const [name, setName] = useState(p?.name ?? '');
  const [color, setColor] = useState(p?.color ?? (COLORS.find((c) => !persons.value.some((x) => x.color === c)) ?? COLORS[persons.value.length % COLORS.length]));
  const [portion, setPortion] = useState(p?.portion ?? 1);
  const [active, setActive] = useState(p?.active ?? true);
  const [allergies, setAllergies] = useState(splitList(p?.allergies));
  const [dislikes, setDislikes] = useState(splitList(p?.dislikes));
  const [diet, setDiet] = useState(p?.diet ?? '');
  const [birthYear, setBirthYear] = useState(p?.birthYear ? String(p.birthYear) : '');
  const [sex, setSex] = useState(p?.sex ?? '');
  const [height, setHeight] = useState(p?.heightCm ? String(p.heightCm) : '');
  const [weight, setWeight] = useState(p?.weightKg ? String(p.weightKg).replace('.', ',') : '');
  const [activity, setActivity] = useState(p?.activity ?? '');
  const [goal, setGoal] = useState(p?.goal ?? '');
  const [sport, setSport] = useState(p?.sport ?? null);
  const [sportOpen, setSportOpen] = useState(false);
  const [sportUrl, setSportUrl] = useState('https://sport.maidev.dk');
  const [sportKey, setSportKey] = useState('');
  const [sportBusy, setSportBusy] = useState(false);
  const sp = sport?.profile;
  async function linkSport() {
    if (!p) return;
    setSportBusy(true);
    try {
      const np = await api<Person>('PUT', `/api/persons/${p.id}/sport`, { url: sportUrl, key: sportKey.trim() });
      setSport(np.sport); setSportOpen(false); setSportKey('');
      say(`${p.name} ist mit Sport verbunden`);
      loadPersons();
    } catch (e) { fail(e); } finally { setSportBusy(false); }
  }
  async function syncSportNow() {
    if (!p) return;
    setSportBusy(true);
    try { const np = await api<Person>('POST', `/api/persons/${p.id}/sport/sync`); setSport(np.sport); say('Daten aus Sport geholt'); loadPersons(); }
    catch (e) { fail(e); } finally { setSportBusy(false); }
  }
  async function unlinkSport() {
    if (!p || !confirm(`Verbindung von ${p.name} zu Sport trennen?`)) return;
    await api('DELETE', `/api/persons/${p.id}/sport`).catch(fail);
    setSport(null); loadPersons();
  }
  async function save(e: Event) {
    e.preventDefault();
    const body = { ...(p ?? {}), name, color, portion, active, allergies: joinList(allergies), dislikes: joinList(dislikes), diet,
      birthYear: birthYear || null, sex: sex || null, heightCm: height || null, weightKg: weight.replace(',', '.') || null, activity: activity || null, goal: goal || null };
    try {
      await api(p ? 'PUT' : 'POST', p ? `/api/persons/${p.id}` : '/api/persons', body);
      await loadPersons();
      onClose();
    } catch (err) { fail(err); }
  }
  async function remove() {
    if (!p || !confirm(`${p.name} aus dem Haushalt entfernen? Die Bewertungen gehen dabei verloren.`)) return;
    try { await api('DELETE', `/api/persons/${p.id}`); await loadPersons(); onClose(); } catch (e) { fail(e); }
  }
  return (
    <Sheet title={p ? p.name : 'Neue Person'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <label>Name<input value={name} onInput={(e) => setName(e.currentTarget.value)} required /></label>
        <div class="field-label">Farbe</div>
        <div class="colors">{COLORS.map((c) => <button type="button" class={`color ${c === color ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />)}</div>
        <div class="field-label">Portionsgröße</div>
        <div class="row"><span class="grow">{portionLabel(portion)}</span><Stepper value={portion} onChange={setPortion} min={0.25} max={3} step={0.25} /></div>
        <p class="muted small">1 = Erwachsene Portion, ½ = Kind, ¼ = Kleinkind. Gilt, solange die App den Bedarf nicht selbst ausrechnen kann (Angaben unten).</p>
        <label class="check-row"><input type="checkbox" checked={active} onChange={(e) => setActive(e.currentTarget.checked)} /> Isst normalerweise mit</label>
        <div class="field-label">Mag nicht</div>
        <TagInput value={dislikes} onChange={setDislikes} suggestions={COMMON_DISLIKES} placeholder="z. B. Käse, Rosenkohl" />
        <div class="field-label">Allergien / Unverträglichkeiten</div>
        <TagInput value={allergies} onChange={setAllergies} suggestions={COMMON_ALLERGIES} placeholder="z. B. Nüsse" hard />
        <div class="field-label">Ernährung</div>
        <div class="chips">
          {['', 'Vegetarisch', 'Vegan', 'Pescetarisch', 'Ohne Schwein'].map((d) => <button type="button" class={`chip ${diet.toLowerCase() === d.toLowerCase() ? 'on' : ''}`} onClick={() => setDiet(d)}>{d || 'Isst alles'}</button>)}
        </div>
        <p class="muted small">Gruppen werden erkannt: „Käse“ findet auch Feta und Parmesan, „Pilze“ auch Champignons. Rezepte zeigen dann, für wen etwas nicht passt, und der Wochenplan warnt.</p>

        <h3 class="sub-head">Wie viel isst {name || 'die Person'}?</h3>
        <p class="muted small">Mit diesen Angaben rechnet die App den Kalorienbedarf aus und passt die Portionen an. Bei Kindern reicht das Geburtsjahr.{p?.sport ? ' Was Sport weiß, hat Vorrang.' : ''}</p>
        {p && (sport ? (
          <div class="sport-box">
            <div class="row"><span class="sport-logo" aria-hidden="true">🏃</span><span class="grow"><b>Mit Sport verbunden</b><br /><span class="muted small">{sport.url.replace(/^https?:\/\//, '')}{sport.syncedAt ? ` · abgeglichen ${new Date(sport.syncedAt).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}</span></span></div>
            {sport.error && <p class="error small">{sport.error}</p>}
            {sp && <p class="small">{[sp.age && `${sp.age} Jahre`, sp.heightCm && `${sp.heightCm} cm`, sp.weightKg && `${String(sp.weightKg).replace('.', ',')} kg`, sp.bmrKcal && `Grundumsatz ${sp.bmrKcal} kcal (gemessen)`, sp.goal && `Ziel: ${sp.goal}`].filter(Boolean).join(' · ')}{sp.goalsText ? <><br /><span class="muted">„{sp.goalsText}“</span></> : null}</p>}
            <div class="row"><button type="button" class="btn small" onClick={syncSportNow} disabled={sportBusy}><Icon name="refresh" size={16} /> Jetzt abgleichen</button><span class="grow" /><button type="button" class="btn small ghost danger" onClick={unlinkSport}>Trennen</button></div>
          </div>
        ) : sportOpen ? (
          <div class="sport-box">
            <b>Mit Sport verbinden</b>
            <ol class="small how">
              <li>In der Sport-App: <b>Mehr → HelloBroch verbinden → Schlüssel erstellen</b>.</li>
              <li>Den Schlüssel (fängt mit „shb_“ an) kopieren und hier einfügen.</li>
            </ol>
            <label>Sport-Adresse<input value={sportUrl} onInput={(e) => setSportUrl(e.currentTarget.value)} inputMode="url" autoCapitalize="off" /></label>
            <label>Schlüssel<input value={sportKey} onInput={(e) => setSportKey(e.currentTarget.value)} placeholder="shb_…" autoCapitalize="off" autoCorrect="off" spellcheck={false} /></label>
            <div class="row"><button type="button" class="btn ghost" onClick={() => setSportOpen(false)}>Abbrechen</button><span class="grow" /><button type="button" class="btn primary" onClick={linkSport} disabled={sportBusy || !sportKey.trim()}>{sportBusy ? 'Verbindet …' : 'Verbinden'}</button></div>
          </div>
        ) : (
          <button type="button" class="btn sport-link" onClick={() => setSportOpen(true)}><span aria-hidden="true">🏃</span> Mit der Sport-App verbinden<span class="muted small"> · Training zählt dann mit</span></button>
        ))}
        <div class="field-grid">
          <label>Geburtsjahr<input inputMode="numeric" value={birthYear} onInput={(e) => setBirthYear(e.currentTarget.value.replace(/\D/g, '').slice(0, 4))} placeholder="z. B. 1990" /></label>
          <label>Größe (cm)<input inputMode="numeric" value={height} onInput={(e) => setHeight(e.currentTarget.value.replace(/\D/g, '').slice(0, 3))} placeholder="z. B. 178" /></label>
          <label>Gewicht (kg)<input inputMode="decimal" value={weight} onInput={(e) => setWeight(e.currentTarget.value.replace(/[^\d,.]/g, '').slice(0, 5))} placeholder="z. B. 75" /></label>
        </div>
        <div class="field-label">Geschlecht <span class="muted small">(für die Bedarfsformel)</span></div>
        <div class="chips">{[['', 'keine Angabe'], ['w', 'weiblich'], ['m', 'männlich']].map(([k, l]) => <button type="button" class={`chip ${sex === k ? 'on' : ''}`} onClick={() => setSex(k)}>{l}</button>)}</div>
        {!sport && <>
          <div class="field-label">Im Alltag</div>
          <div class="chips">{[['wenig', 'Wenig Bewegung'], ['mittel', 'Etwas aktiv'], ['viel', 'Sehr aktiv']].map(([k, l]) => <button type="button" class={`chip ${activity === k || (!activity && k === 'mittel') ? 'on' : ''}`} onClick={() => setActivity(k)}>{l}</button>)}</div>
        </>}
        <div class="field-label">Ziel</div>
        <div class="chips">{[['', sp?.goal ? `wie in Sport (${sp.goal})` : 'Halten'], ['abnehmen', 'Abnehmen'], ['zunehmen', 'Muskeln / zunehmen']].map(([k, l]) => <button type="button" class={`chip ${goal === k || (k === '' && goal === 'halten') ? 'on' : ''}`} onClick={() => setGoal(k)}>{l}</button>)}</div>
        <div class="row">
          {p && !p.userId && <button type="button" class="btn ghost danger" onClick={remove}><Icon name="trash" size={18} /> Entfernen</button>}
          <span class="grow" />
          <button class="btn primary">Speichern</button>
        </div>
      </form>
    </Sheet>
  );
}

function UserSheet({ onClose }: { onClose: () => void }) {
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  async function save(e: Event) {
    e.preventDefault();
    try {
      await api('POST', '/api/users', { displayName, username, password, isAdmin });
      say(`Konto „${username}“ angelegt`);
      onClose();
    } catch (err) { fail(err); }
  }
  return (
    <Sheet title="Neues Konto" onClose={onClose}>
      <form class="form" onSubmit={save}>
        <p class="muted small">Legt auch eine neue Person im Haushalt an. Gib Benutzername und Passwort dann an das Familienmitglied weiter.</p>
        <label>Name<input value={displayName} onInput={(e) => setDisplayName(e.currentTarget.value)} placeholder="z. B. Lisa" required /></label>
        <label>Benutzername<input value={username} onInput={(e) => setUsername(e.currentTarget.value)} autoCapitalize="off" required /></label>
        <label>Passwort<input value={password} onInput={(e) => setPassword(e.currentTarget.value)} minLength={6} required /></label>
        <label class="check-row"><input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.currentTarget.checked)} /> Admin (darf Konten verwalten)</label>
        <button class="btn primary big">Konto anlegen</button>
      </form>
    </Sheet>
  );
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
  const [old, setOld] = useState('');
  const [next, setNext] = useState('');
  return (
    <Sheet title="Passwort ändern" onClose={onClose}>
      <form class="form" onSubmit={(e) => { e.preventDefault(); api('POST', '/api/me/password', { old, new: next }).then(() => { say('Passwort geändert'); onClose(); }).catch(fail); }}>
        <label>Altes Passwort<input type="password" value={old} onInput={(e) => setOld(e.currentTarget.value)} autoComplete="current-password" required /></label>
        <label>Neues Passwort<input type="password" value={next} onInput={(e) => setNext(e.currentTarget.value)} autoComplete="new-password" minLength={6} required /></label>
        <button class="btn primary big">Ändern</button>
      </form>
    </Sheet>
  );
}

/** Claude auf dem Server: Zustand, Nährwerte nachholen, Portionen nach Bedarf */
function ClaudeSection() {
  const st = ai.value;
  const [busy, setBusy] = useState(false);
  async function estimateAll() {
    setBusy(true);
    try {
      const r = await waitJob<{ updated: number }>(await api<Job<{ updated: number }>>('POST', '/api/ai/nutrition', {}));
      say(`Nährwerte für ${r.updated} ${r.updated === 1 ? 'Rezept' : 'Rezepte'} geschätzt`);
      loadRecipes().catch(() => {});
    } catch (e) { fail(e); } finally { setBusy(false); loadAi(); }
  }
  async function setAuto(v: boolean) {
    try { await api('PUT', '/api/settings', { autoPortions: v }); loadAi(); } catch (e) { fail(e); }
  }
  if (!st) return null;
  return (
    <section class="section claude-section">
      <div class="section-head"><h2><Icon name="sparkle" size={18} /> Claude</h2><span class={`status-dot ${st.ready ? 'ok' : st.mode === 'off' ? '' : 'warn'}`}>{st.mode === 'off' ? 'nicht eingerichtet' : st.limitedUntil ? 'Limit erreicht' : st.mode === 'mock' ? 'Testmodus' : 'bereit'}</span></div>
      {st.mode === 'off' ? (
        <div class="small">
          <p>Claude plant die Woche und schätzt Nährwerte, mit deinem normalen Claude-Abo (wie in Sport, ohne API-Schlüssel). Einrichten auf dem Server:</p>
          <ol class="how">
            <li>Am PC einmal <code>claude setup-token</code> ausführen und den Schlüssel kopieren (fängt mit <code>sk-ant-oat</code> an).</li>
            <li>In TrueNAS bei der App HelloBroch die Umgebungsvariable <code>CLAUDE_CODE_OAUTH_TOKEN</code> mit diesem Schlüssel eintragen.</li>
            <li>App neu starten. Genaue Schritte: docs/TRUENAS.md im Projekt.</li>
          </ol>
        </div>
      ) : (
        <>
          <p class="muted small">Modell: {st.model}. Nutzt dein Claude-Abo; Anfragen laufen nacheinander.{st.lastError ? ` Letzter Fehler: ${st.lastError}` : ''}</p>
          <div class="list">
            <button class="list-row" onClick={estimateAll} disabled={busy || !st.ready || !st.missingNutrition}>
              <Icon name="flame" size={18} />
              <span class="grow">Nährwerte schätzen<br /><span class="muted small">{busy ? 'Claude rechnet …' : st.missingNutrition ? `${st.missingNutrition} ${st.missingNutrition === 1 ? 'Rezept hat' : 'Rezepte haben'} noch keine` : 'Alle Rezepte haben Nährwerte'}</span></span>
            </button>
          </div>
        </>
      )}
      <label class="switch-row">
        <span class="grow"><b>Portionen nach Bedarf</b><br /><span class="muted small">Jeder bekommt so viel, wie er an dem Tag braucht (Körperdaten, Ziel, Training aus Sport). Aus: feste Portionsgrößen.</span></span>
        <input type="checkbox" class="switch" checked={st.autoPortions} onChange={(e) => setAuto(e.currentTarget.checked)} />
      </label>
    </section>
  );
}
