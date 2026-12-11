import { useEffect, useState } from 'preact/hooks';
import { api, cleanUrl, DEFAULT_SERVER, isAndroid, isTauri, offline, servedByServer, session, setSession } from './api';
import { back, closeToast, go, loadBase, me, route, toast } from './state';
import { Icon } from './ui';
import { checkForUpdate, dismissUpdate, installUpdate, update, updateState } from './update';
import { RecipesPage, RecipePage, RecipeEditPage } from './pages/recipes';
import { WeekPage } from './pages/week';
import { ShoppingPage } from './pages/shopping';
import { MorePage } from './pages/more';

export function App() {
  const s = session.value;
  if (!s && !servedByServer()) return <Login needServer />;
  if (!s) return <Login />;
  return <Main />;
}

function Main() {
  const [err, setErr] = useState('');
  useEffect(() => {
    loadBase().catch((e) => setErr(e.message));
    checkForUpdate();
    const onFocus = () => { if (document.visibilityState === 'visible') checkForUpdate(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [session.value?.token]);

  // Android-Zurück-Taste: erst offenes Fenster schließen, dann eine Seite zurück, dann zur Rezeptliste, dann App in den Hintergrund
  useEffect(() => {
    if (!isAndroid()) return;
    let h: { remove: () => void } | undefined;
    import('@capacitor/app').then(async ({ App: Cap }) => {
      h = await Cap.addListener('backButton', () => {
        if (document.querySelector('.sheet-bg')) { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return; }
        const cur = route.value;
        if (/^\/rezept\//.test(cur)) back('/rezepte');
        else if (cur !== '/rezepte') go('/rezepte');
        else Cap.minimizeApp();
      });
    });
    return () => h?.remove();
  }, []);

  const r = route.value;
  const tab = r.startsWith('/woche') ? 'woche' : r.startsWith('/einkauf') ? 'einkauf' : r.startsWith('/mehr') ? 'mehr' : 'rezepte';
  let page;
  let m: RegExpMatchArray | null;
  if ((m = r.match(/^\/rezept\/(\d+)\/bearbeiten/))) page = <RecipeEditPage id={+m[1]} />;
  else if (r.startsWith('/rezept/neu')) page = <RecipeEditPage id={null} />;
  else if ((m = r.match(/^\/rezept\/(\d+)/))) page = <RecipePage id={+m[1]} />;
  else if (tab === 'woche') page = <WeekPage />;
  else if (tab === 'einkauf') page = <ShoppingPage />;
  else if (tab === 'mehr') page = <MorePage />;
  else page = <RecipesPage />;

  return (
    <div class="layout">
      <nav class="nav">
        <div class="brand"><img src="favicon.svg" alt="" width="34" height="34" /> HelloBroch</div>
        <NavLink to="/rezepte" icon="book" label="Rezepte" active={tab === 'rezepte'} />
        <NavLink to="/woche" icon="calendar" label="Woche" active={tab === 'woche'} />
        <NavLink to="/einkauf" icon="cart" label="Einkauf" active={tab === 'einkauf'} />
        <NavLink to="/mehr" icon="more" label="Mehr" active={tab === 'mehr'} />
      </nav>
      <main class="main">
        {offline.value && <div class="banner warn">Offline: du siehst den zuletzt geladenen Stand. Abgehaktes wird später gesendet.</div>}
        {err && !me.value && <div class="banner warn">{err}</div>}
        <UpdateBanner />
        {page}
      </main>
      {toast.value && (
        <div class="toast" role="status">
          <span>{toast.value.msg}</span>
          {toast.value.undo && <button class="toast-btn" onClick={() => { const u = toast.value?.undo; closeToast(); u?.(); }}>Rückgängig</button>}
        </div>
      )}
    </div>
  );
}

const NavLink = ({ to, icon, label, active }: { to: string; icon: string; label: string; active: boolean }) => (
  <a href={'#' + to} class={`nav-link ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></a>
);

function UpdateBanner() {
  const u = update.value;
  if (!u) return null;
  const st = updateState.value;
  return (
    <div class="banner update">
      <span>Neue Version {u.version} ist da.</span>
      {st.phase === 'downloading' ? <span>Lädt … {st.percent >= 0 ? `${st.percent} %` : ''}</span>
        : st.phase === 'installing' ? <span>Installation startet …</span>
        : <>
          {st.phase === 'error' && <span>Download fehlgeschlagen.</span>}
          <button class="btn small primary" onClick={installUpdate}>Aktualisieren</button>
          <button class="btn small ghost" onClick={dismissUpdate}>Später</button>
        </>}
    </div>
  );
}

function Login({ needServer = false }: { needServer?: boolean }) {
  const [server, setServer] = useState(localStorage.getItem('hb.server') ?? DEFAULT_SERVER);
  const [editServer, setEditServer] = useState(false);
  const [setup, setSetup] = useState<boolean | null>(needServer ? null : null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const base = needServer ? cleanUrl(server) : '';

  // Ohne Konten auf dem Server: das erste Konto anlegen (wird Admin)
  useEffect(() => {
    if (needServer && !base) { setSetup(null); return; }
    const t = setTimeout(() => {
      api<{ setup: boolean }>('GET', '/api/auth/status', undefined, base).then((r) => { setSetup(r.setup); setError(''); }).catch(() => setSetup(null));
    }, needServer ? 500 : 0);
    return () => clearTimeout(t);
  }, [base]);

  const device = isAndroid() ? 'Android-App' : isTauri() ? 'Desktop-App' : navigator.userAgent.includes('Firefox') ? 'Firefox' : 'Browser';
  async function submit(e: Event) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (needServer && !base) throw new Error('Bitte die Server-Adresse eingeben.');
      const r = setup
        ? await api<{ token: string }>('POST', '/api/auth/setup', { username: username.trim(), password, displayName: displayName.trim() || username.trim(), device }, base)
        : await api<{ token: string }>('POST', '/api/auth/login', { username: username.trim(), password, device }, base);
      if (needServer) localStorage.setItem('hb.server', base);
      setSession({ serverUrl: base || location.origin, token: r.token });
      if (isTauri()) location.reload(); // Desktop: weiter zur Oberfläche des Servers
    } catch (err) {
      setError((err as Error).message === 'Keine Verbindung zum Server' ? 'Server nicht erreichbar. Stimmt die Adresse?' : (err as Error).message);
    } finally { setBusy(false); }
  }

  return (
    <div class="login">
      <form class="login-card" onSubmit={submit}>
        <img src="favicon.svg" alt="" width="96" height="96" />
        <h1>HelloBroch</h1>
        <p class="muted">{setup ? 'Willkommen! Lege das erste Konto an. Es wird Admin und kann später Konten für die Familie anlegen.' : 'Wochenplan, Rezepte und Einkaufsliste für die Familie.'}</p>
        {needServer && (editServer ? (
          <label>Server-Adresse
            <input value={server} onInput={(e) => setServer(e.currentTarget.value)} placeholder="z. B. https://hellobroch.maidev.dk oder 192.168.1.20:30091" inputMode="url" autoCapitalize="off" autoCorrect="off" required />
          </label>
        ) : (
          <p class="muted small">Server: {base.replace(/^https?:\/\//, '')} · <button type="button" class="link-btn" onClick={() => setEditServer(true)}>ändern</button></p>
        ))}
        {setup && <label>Dein Name<input value={displayName} onInput={(e) => setDisplayName(e.currentTarget.value)} placeholder="z. B. Jonas" /></label>}
        <label>Benutzername<input value={username} onInput={(e) => setUsername(e.currentTarget.value)} autoComplete="username" autoCapitalize="off" autoCorrect="off" required /></label>
        <label>Passwort<input type="password" value={password} onInput={(e) => setPassword(e.currentTarget.value)} autoComplete={setup ? 'new-password' : 'current-password'} minLength={setup ? 6 : undefined} required /></label>
        {error && <p class="error">{error}</p>}
        <button class="btn primary big" disabled={busy}>{busy ? 'Einen Moment …' : setup ? 'Konto anlegen' : 'Anmelden'}</button>
      </form>
    </div>
  );
}
