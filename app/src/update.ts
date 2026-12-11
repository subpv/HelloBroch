// Updates wie bei juice:
// - Android: die App fragt /app/latest.json beim Server, zeigt einen Hinweis und installiert die neue APK direkt vom Server.
// - Browser und Desktop-App: die Oberfläche kommt vom Server; ist dort eine neuere Version, lädt die Seite einfach neu.
import { signal } from '@preact/signals';
import { session, isAndroid, servedByServer } from './api';

declare const __APP_VERSION__: string;
export const APP_VERSION = __APP_VERSION__;

interface UpdateInfo { version: string; url: string }
export const update = signal<UpdateInfo | null>(null);
export const updateState = signal<{ phase: 'idle' | 'downloading' | 'installing' | 'error'; percent: number }>({ phase: 'idle', percent: 0 });

const parts = (v: string) => v.replace(/^v/, '').split(/[.-]/).map((n) => parseInt(n) || 0);
export function isNewer(a: string, b: string) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

export async function checkForUpdate(manual = false): Promise<'newer' | 'latest' | 'error' | 'unsupported'> {
  const server = session.value?.serverUrl ?? (servedByServer() ? location.origin : '');
  if (!server) return 'unsupported';
  try {
    if (isAndroid()) {
      const { App } = await import('@capacitor/app');
      const installed = (await App.getInfo()).version;
      const res = await fetch(`${server}/app/latest.json`, { cache: 'no-store' });
      if (!res.ok) return res.status === 404 ? 'unsupported' : 'error';
      const latest = await res.json();
      if (!isNewer(latest.version, installed)) return 'latest';
      if (manual || localStorage.getItem('hb.skipUpdate') !== latest.version) update.value = { version: latest.version, url: server + latest.apk };
      return 'newer';
    }
    if (!servedByServer() || APP_VERSION.endsWith('-dev')) return 'unsupported';
    const res = await fetch(`${server}/api/health`, { cache: 'no-store' });
    const { version } = await res.json();
    if (!version || version === APP_VERSION || version.endsWith('-dev')) return 'latest';
    if (sessionStorage.getItem('hb.reloadedFor') === version && !manual) return 'newer'; // nicht im Kreis neu laden
    sessionStorage.setItem('hb.reloadedFor', version);
    location.reload();
    return 'newer';
  } catch { return 'error'; }
}

export async function installUpdate() {
  const u = update.value;
  if (!u || updateState.value.phase === 'downloading') return;
  const { registerPlugin } = await import('@capacitor/core');
  const Installer = registerPlugin<any>('Installer');
  updateState.value = { phase: 'downloading', percent: 0 };
  const h = await Installer.addListener('progress', (e: { percent: number }) => (updateState.value = { phase: 'downloading', percent: e.percent }));
  try {
    const r = await Installer.install({ url: u.url });
    updateState.value = r.needsPermission ? { phase: 'idle', percent: 0 } : { phase: 'installing', percent: 100 };
    if (r.started) setTimeout(() => (updateState.value = { phase: 'idle', percent: 0 }), 4000);
  } catch {
    updateState.value = { phase: 'error', percent: 0 };
  } finally { h.remove(); }
}

export function dismissUpdate() {
  if (update.value) localStorage.setItem('hb.skipUpdate', update.value.version);
  update.value = null;
}
