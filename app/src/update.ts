// Updates:
// - Android: kommen über den BrochStore (store.maidev.dk), die App selbst sucht nicht danach.
// - Browser und Desktop-App: die Oberfläche kommt vom Server; ist dort eine neuere Version, lädt die Seite einfach neu.
import { session, isAndroid, servedByServer } from './api';

declare const __APP_VERSION__: string;
export const APP_VERSION = __APP_VERSION__;

/** Läuft die Oberfläche vom Server und hat der Server eine neuere Version? Dann einmal neu laden. */
export async function reloadIfServerNewer() {
  const server = session.value?.serverUrl ?? (servedByServer() ? location.origin : '');
  if (!server || isAndroid() || !servedByServer() || APP_VERSION.endsWith('-dev')) return;
  try {
    const res = await fetch(`${server}/api/health`, { cache: 'no-store' });
    const { version } = await res.json();
    if (!version || version === APP_VERSION || version.endsWith('-dev')) return;
    if (sessionStorage.getItem('hb.reloadedFor') === version) return; // nicht im Kreis neu laden
    sessionStorage.setItem('hb.reloadedFor', version);
    location.reload();
  } catch { /* offline: egal */ }
}
