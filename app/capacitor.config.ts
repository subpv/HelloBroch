import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dk.maidev.hellobroch',
  appName: 'HelloBroch',
  webDir: 'dist',
  backgroundColor: '#fbf6ef',
  // Der Server läuft oft als http://<NAS-IP>:Port im Heimnetz: unverschlüsselte Verbindungen erlauben (wie bei Sport).
  server: { androidScheme: 'http', cleartext: true },
  android: { allowMixedContent: true },
};
export default config;
