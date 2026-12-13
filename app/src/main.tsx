import { render } from 'preact';
import { App } from './App';
import { InstallHint } from './installHint';
import { isTauri, session, setSession } from './api';
import './styles.css';
import { applyTheme } from './theme';

applyTheme();

// Desktop-App kommt vom Server zurück mit "#token=…" (siehe unten): Anmeldung übernehmen.
const m = location.hash.match(/^#token=([\w-]+)/);
if (m) { setSession({ serverUrl: location.origin, token: m[1] }); history.replaceState(null, '', location.pathname + '#/rezepte'); }
const params = new URLSearchParams(location.search);
if (params.get('shell') === 'desktop') localStorage.setItem('hb.shell', 'desktop');
if (isTauri() || localStorage.getItem('hb.shell') === 'desktop') document.documentElement.classList.add('desktop-app');

// Die Desktop-App öffnet die Oberfläche des Servers, damit ein Server-Update auch die Desktop-App aktualisiert.
// Die mitgelieferte Oberfläche ist nur für die erste Anmeldung und wenn der Server nicht erreichbar ist.
async function start() {
  const s = session.value;
  if (isTauri() && s) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 5000);
      await fetch(s.serverUrl + '/api/health', { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      location.replace(`${s.serverUrl}/?shell=desktop#token=${s.token}`);
      return;
    } catch { /* Server nicht erreichbar: mitgelieferte Oberfläche benutzen */ }
  }
  render(<><App /><InstallHint /></>, document.getElementById('app')!);
}
start();
