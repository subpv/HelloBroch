import { signal } from '@preact/signals';
import { isAndroid } from './api';

/** Darstellung: wie das Gerät (auto), immer dunkel (wie Sport) oder immer hell (wie Write) */
export type Theme = 'auto' | 'dark' | 'light';
export const theme = signal<Theme>((localStorage.getItem('hb.theme') as Theme) || 'auto');

const mq = matchMedia('(prefers-color-scheme: light)');
export const isDark = () => (theme.value === 'auto' ? !mq.matches : theme.value === 'dark');

export function applyTheme() {
  const root = document.documentElement;
  if (theme.value === 'auto') delete root.dataset.theme; else root.dataset.theme = theme.value;
  const dark = isDark();
  const bg = dark ? '#0e1311' : '#f5f6f1';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  // Android: Status- und Navigationsleiste passend färben (siehe ThemePlugin.java)
  if (isAndroid()) {
    import('@capacitor/core').then(({ registerPlugin }) => {
      const T = registerPlugin<{ setBars(o: { dark: boolean; bg: string; nav: string }): Promise<void> }>('Theme');
      T.setBars({ dark, bg, nav: dark ? '#0e1311' : '#ffffff' }).catch(() => { /* ältere App ohne Plugin */ });
    });
  }
}
export function setTheme(t: Theme) {
  theme.value = t;
  if (t === 'auto') localStorage.removeItem('hb.theme'); else localStorage.setItem('hb.theme', t);
  applyTheme();
}
mq.addEventListener('change', () => { if (theme.value === 'auto') applyTheme(); });
