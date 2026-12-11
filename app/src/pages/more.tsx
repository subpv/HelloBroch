import { useEffect, useState } from 'preact/hooks';
import { api, isAndroid, session, setSession, type Person, type User } from '../api';
import { fail, loadPersons, loadRecipes, me, persons, refresh, say } from '../state';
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
  useEffect(() => { loadPersons().catch(fail); loadPantry(); loadUsers(); }, [isAdmin, refresh.value]);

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
              <span class="grow"><b>{p.name}</b>{p.id === me.value?.personId && ' (ich)'}<br /><span class="muted small">{portionLabel(p.portion)}{!p.active && ' · isst meist nicht mit'}{p.username ? ` · Konto „${p.username}“` : ''}{p.allergies ? ` · ⚠️ ${p.allergies}` : ''}{p.diet ? ` · ${p.diet}` : ''}{p.dislikes ? <><br />mag nicht: {p.dislikes}</> : null}</span></span>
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

      <section class="section">
        <h2>Vorrat</h2>
        <p class="muted small">Was du immer im Haus hast. Kommt nicht auf die Einkaufsliste, sondern nur unter „Hast du das noch?“.</p>
        <div class="chips">
          {pantry.map((p) => <span class="chip static">{p.name}<button class="chip-x" aria-label={`${p.name} entfernen`} onClick={() => api('DELETE', `/api/pantry/${encodeURIComponent(p.key)}`).then(loadPantry)}>×</button></span>)}
        </div>
        <form class="add-row" onSubmit={(e) => { e.preventDefault(); if (pantryName.trim()) api('POST', '/api/pantry', { name: pantryName.trim() }).then(() => { setPantryName(''); loadPantry(); }).catch(fail); }}>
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
  async function save(e: Event) {
    e.preventDefault();
    const body = { ...(p ?? {}), name, color, portion, active, allergies: joinList(allergies), dislikes: joinList(dislikes), diet };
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
        <p class="muted small">1 = Erwachsene Portion, ½ = Kind, ¼ = Kleinkind. Danach richtet sich die Menge auf der Einkaufsliste.</p>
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
