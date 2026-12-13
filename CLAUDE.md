# HelloBroch – Notizen für Claude

Private Familien-App (Wochenplan, Rezepte, Einkaufsliste) des Besitzers. Hobbyprojekt. Repo: `https://git.maidev.dk/marlo/hellobroch` (Gitea). Server auf TrueNAS SCALE unter `https://hellobroch.maidev.dk` (Cloudflare-Tunnel, Standard in `api.ts` → `DEFAULT_SERVER`),
Apps für Android und Fedora. **Alles auf Deutsch** (Oberfläche, Texte, Anleitungen). Konzept und offene Schritte: `KONZEPT.md`.
Aufbau ist von `juice` übernommen; die Sport-App des Besitzers ist `sport`. Android-Updates verteilt der BrochStore (store.maidev.dk), die App hat keinen eigenen Updater.

## Aufbau
- `server/src/index.ts` – HTTP-Server + alle API-Routen (ohne Framework), `db.ts` Schema (node:sqlite), `importer.ts` Rezept-Import
  (JSON-LD schema.org/Recipe), `examples.ts` eigene Beispielrezepte. Gebündelt mit esbuild zu `server/dist/server.mjs`.
- `app/src/shared/units.ts` – Einheiten, `parseIngredient`, `fmtAmount` (deutsche Brüche/Komma), `mergeIngredients`
  (Einkaufsliste: g/kg, ml/l, Löffel bleiben Löffel, Zähleinheiten werden aufgerundet). `categories.ts` – Abteilungen per Stichwort
  (längstes Stichwort gewinnt). Beide werden vom Server mitgebündelt. Tests: `server/test/*.test.ts`.
- `app/src/` – Preact + Signals. `App.tsx` (Login/Erst-Einrichtung, Navigation über `#/…`), `pages/recipes.tsx`, `pages/week.tsx`,
  `pages/shopping.tsx`, `pages/more.tsx`, `api.ts` (Token, Offline-Cache für GET, Warteschlange fürs Abhaken), `update.ts`.
- Claude & Sport: `server/src/claude.ts` (Claude-Code-CLI mit Abo-Token wie in Sport, Warteschlange, Hintergrund-Jobs),
  `ai.ts` (Nährwerte schätzen, Wochenvorschlag, Bedarfstabelle), `sport.ts` (Abruf der Sport-Schnittstelle,
  `docs/SPORT-SCHNITTSTELLE.md`), `app/src/shared/needs.ts` (Bedarf + Portionen, Server und App). Das Claude-Programm steckt nicht im Image
  (300-MB-Datei, Cloudflare erlaubt max. 100 MB pro Upload): `ensureClaudeCli` lädt es beim Start nach `/data/claude-cli`. Lokal testen mit
  `HB_CLAUDE=mock`; der Prompt fürs Sport-Gegenstück steht in `docs/SPORT-PROMPT.md`.
- Datenmodell: ein Server = ein Haushalt. `users` (Login) ↔ `persons` (essen mit, `portion`, `active`, Allergien). `meals.eaters` =
  JSON-Liste von Personen-IDs + `guests`; Portionen = Summe der Portionsgrößen + Gäste. Einkaufs-Häkchen pro Wochenbereich (`shop_checks`).
- Android: `app/android` (Capacitor 7), Paketname `dk.maidev.hellobroch` nie ändern. `store/` = Angaben für den BrochStore (Deutsch + Englisch: `"en"` in `store.json`, `description.en.md`).
  Klartext-HTTP ist erlaubt (Server im Heimnetz ohne HTTPS).
- Desktop: `app/src-tauri` (Tauri 2). `main.tsx` leitet die Desktop-App auf die Oberfläche des Servers um (`#token=` übergibt die Anmeldung),
  damit sie mit dem Server aktualisiert wird.

## Prüfen
- `cd server && npm test && npx tsc --noEmit && npm run build`
- `cd app && npx tsc --noEmit && npx vite build`
- Oberfläche testen: Server mit `HB_CLAUDE=mock HB_DATA_DIR=<tmp> HB_WEB_DIR=../app/dist PORT=8099 node dist/server.mjs` starten, mit Playwright
  klicken (Handy 390×844, Desktop 1280×800). Beim ersten Öffnen legt man das Admin-Konto an; „Beispiele laden“ füllt Rezepte.

## Release
`docs/RELEASE.md`. Tag `v1.2.3` (mit Nachricht = Release-Notizen: Deutsch, dann Zeile `English:` und englischer Text) → `.gitea/workflows/store-release.yml` → signierte APK am
Gitea-Release (versionCode 10203) + `git.maidev.dk/marlo/hellobroch:latest`. Nur Gitea-eigene Workflows (`gitea.*`, kein Marketplace).
Secrets auf Benutzer-Ebene: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`apps`), `RELEASE_TOKEN`.
Seit dem Umzug nach Gitea (v1.0.0) gilt der neue Schlüssel: nie mehr ändern.
Nicht ohne Auftrag releasen.

## Regeln
- Der Besitzer ist kein Entwickler: einfach erklären, Befehle zum Kopieren, einer pro Block.
- Keine Rezepte oder Bilder von Rezeptseiten ins Repo kopieren; der Import passiert zur Laufzeit beim Besitzer.
- Keine Secrets, Keystores oder Passwörter committen.
