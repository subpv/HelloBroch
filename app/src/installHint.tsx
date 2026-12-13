// Hinweis „Zum Home-Bildschirm“ für iPhone und iPad.
// Apple erlaubt Web-Apps keinen Knopf zum Installieren: deshalb zeigen wir, wo man in Safari tippen muss.
// Nur im Browser auf iPhone/iPad, nie in der Android-/Desktop-App, nie wenn die App schon vom Home-Bildschirm läuft.
import { useEffect, useState } from 'preact/hooks';
import { isAndroid, isTauri, session } from './api';

const APP = 'HelloBroch';
const LATER_KEY = 'hb.homeHint.later';
const LATER_DAYS = 3;

const ua = navigator.userAgent;
const isIPhone = /iPhone|iPod/.test(ua);
// iPadOS meldet sich als „Macintosh“, hat aber einen Touchscreen
const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const standalone = (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches;
// Andere Browser und In-App-Browser (Instagram, Facebook …) können nicht „Zum Home-Bildschirm“ wie Safari
const notSafari = !/Safari\//.test(ua) || /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|YaBrowser|DuckDuckGo|Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|TikTok|musical_ly|Twitter|LinkedInApp|Pinterest|WhatsApp/i.test(ua);
const fromStore = new URLSearchParams(location.search).get('from') === 'brochstore';
const de = /^de\b/i.test(navigator.language || '');

const T = de
  ? { title: `Hol dir ${APP} auf deinen Home-Bildschirm:`, add: 'Zum Home-Bildschirm', confirm: 'Hinzufügen',
      safari: `Öffne diese Seite in Safari, dann kannst du ${APP} auf den Home-Bildschirm legen.`, later: 'Später' }
  : { title: `Get ${APP} on your Home Screen:`, add: 'Add to Home Screen', confirm: 'Add',
      safari: `Open this page in Safari, then you can add ${APP} to your Home Screen.`, later: 'Later' };

const q = (t: string) => (de ? `„${t}“` : `“${t}”`);

function laterActive() {
  try { return Date.now() < Number(localStorage.getItem(LATER_KEY) || 0); } catch { return false; }
}

export function InstallHint() {
  const [hidden, setHidden] = useState(() => !fromStore && laterActive());
  const show = (isIPhone || isIPad) && !standalone && !isAndroid() && !isTauri() && !hidden;
  // Platz unten schaffen, damit man alles in der App über das Kärtchen hinaus scrollen und bedienen kann
  useEffect(() => { document.documentElement.classList.toggle('home-hint-on', show && !isIPad); }, [show]);
  if (!show) return null;

  const later = () => {
    try { localStorage.setItem(LATER_KEY, String(Date.now() + LATER_DAYS * 86_400_000)); } catch { /* privat-Modus */ }
    setHidden(true);
  };
  const withNav = !!session.value; // angemeldet: unten liegt die App-Navigation, das Kärtchen sitzt darüber
  const cls = ['home-hint', isIPad ? 'top' : 'bottom', fromStore ? 'big' : '', withNav ? 'with-nav' : ''].join(' ');

  return (
    <aside class={cls} role="dialog" aria-label={notSafari ? T.safari : T.title}>
      <div class="home-hint-card">
        <div class="home-hint-head">
          <img class="home-hint-icon" src="/icons/apple-touch-icon.png" alt="" width={44} height={44} />
          <p class="home-hint-title">{notSafari ? T.safari : T.title}</p>
          <button class="home-hint-later" onClick={later}>{T.later}</button>
        </div>
        {!notSafari && (
          <ol>
            <li>{de
              ? <>Tippe {isIPad ? 'oben' : 'unten'} auf <ShareIcon />{!isIPad && <span class="home-hint-or"> (oder zuerst auf <MoreIcon />)</span>}</>
              : <>Tap <ShareIcon /> {isIPad ? 'at the top' : 'below'}{!isIPad && <span class="home-hint-or"> (or first <MoreIcon />)</span>}</>}</li>
            <li>{q(T.add)} <AddIcon /></li>
            <li>{q(T.confirm)}</li>
          </ol>
        )}
      </div>
      {!notSafari && <div class="home-hint-arrow" aria-hidden="true"><ArrowIcon /></div>}
    </aside>
  );
}

// Symbole wie in Safari (SF Symbols „square.and.arrow.up“, „ellipsis.circle“, „plus.square“), in Safari-Blau
const SVG = { class: 'home-hint-sym', width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } as const;
const ShareIcon = () => <svg {...SVG}><path d="M8.5 9.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7.5a2 2 0 0 0-2-2h-1.5" /><path d="M12 14.5V3" /><path d="M8.5 6.5 12 3l3.5 3.5" /></svg>;
const MoreIcon = () => <svg {...SVG}><circle cx="12" cy="12" r="9" /><circle cx="8" cy="12" r=".9" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none" /><circle cx="16" cy="12" r=".9" fill="currentColor" stroke="none" /></svg>;
const AddIcon = () => <svg {...SVG}><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M12 8v8M8 12h8" /></svg>;
const ArrowIcon = () => <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15" /><path d="m6 13 6 6 6-6" /></svg>;
