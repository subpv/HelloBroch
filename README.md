# HelloBroch 🍲

Wochenplan, Rezepte und Einkaufsliste für die Familie, auf deinem eigenen Server.
Wie ein Kochbox-Abo, nur ohne Box: du entscheidest, was es diese Woche gibt, und die Einkaufsliste schreibt sich von selbst.

- **Rezepte:** selbst anlegen oder per Link von Rezeptseiten importieren, mit Foto, Zeiten und Kalorien
- **Familie bewertet:** jede Person sagt 😋 / 😐 / 🙅, auch für Kinder ohne eigenes Handy
- **Wochenplan:** pro Mahlzeit festlegen, wer mitisst; Gäste dazu, Partner weg, Kinderportionen
- **Vorschläge** nach Bewertungen, mit Warnung bei Allergien und Abneigungen
- **Einkaufsliste:** zusammengefasst, nach Supermarkt-Abteilung sortiert, Vorrat ausgeblendet, abhaken auch offline, teilen
- **Deutsche Mengeneinheiten:** g, kg, ml, l, EL, TL, Prise, Msp., Zehe, Bund, Dose, Packung, Becher …
- **Apps:** Android (über den BrochStore, store.maidev.dk), Fedora, Browser; Updates kommen von selbst

Mit der Sport-App verbunden passen sich Portionen dem Kalorienbedarf an; Claude macht auf Wunsch den Wochenplan. Mehr in [KONZEPT.md](KONZEPT.md).

Repo: https://git.maidev.dk/marlo/hellobroch

## Einrichten
- Server auf TrueNAS SCALE: [docs/TRUENAS.md](docs/TRUENAS.md)
- Neue Version veröffentlichen: [docs/RELEASE.md](docs/RELEASE.md)

## Aufbau
| Ordner | Inhalt |
|---|---|
| `server/` | Node-Server (eine Datei SQLite, kein Framework), gebündelt mit esbuild |
| `app/` | Oberfläche (Preact + TypeScript + Vite), für Android mit Capacitor (`app/android`), für Desktop mit Tauri (`app/src-tauri`) |
| `app/src/shared/` | Mengeneinheiten, Zutaten-Parser, Supermarkt-Abteilungen (von App und Server genutzt) |
| `docs/` | Anleitungen |
| `store/` | Name, Beschreibung, Icon und Screenshots für den BrochStore |
| `.gitea/workflows/` | Release (Tag `v…`), Prüfen, Edge-Image, Desktop-Apps |

## Entwickeln
```bash
cd server && npm install && npm test && npm run build
HB_DATA_DIR=./data HB_WEB_DIR=../app/dist PORT=8099 node dist/server.mjs
```
```bash
cd app && npm install --legacy-peer-deps && npm run build    # oder: npm run dev (Port 5173, leitet /api an 8099 weiter)
```
