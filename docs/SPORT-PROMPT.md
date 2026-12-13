# Prompt für Claude Code im Projekt Sport

Diesen Text in eine neue Claude-Code-Sitzung im Projekt **Sport** einfügen (alles ab der Linie).

---

Bitte baue in Sport eine Verbindung zu meiner Essens-App **HelloBroch** (eigenes Repo `https://git.maidev.dk/marlo/hellobroch`, läuft auf
`https://hellobroch.maidev.dk`). HelloBroch plant das Familienessen und soll wissen, wie viel ich an welchem Tag brauche.
Dafür fragt der HelloBroch-Server **meinen Sport-Server** ab, mit einem Schlüssel, den ich in Sport erstelle.
Sport muss nichts nach HelloBroch senden. Halte dich genau an die Schnittstelle unten, HelloBroch ist schon fertig dafür.

## 1. Kalorien pro Aktivität speichern
- Neue Spalte `activities.calories_kcal REAL` (Migration mit `hasColumn` wie die anderen am Ende von `server/db.js`) und
  `activities.calories_source TEXT` (`'device'` oder `'estimate'`).
- Garmin- und Strava-Import: die gelieferten Kalorien (`calories` bei Garmin, `calories` bei Strava; heute landen sie nur
  im Beschreibungstext, siehe `server/garmin/sync.js` und `server/strava/sync.js`) in die Spalte schreiben, `source='device'`.
- Beim Lesen für HelloBroch werden daraus **aktive** kcal: `max(0, kcal − bmr/1440 × Minuten)`
  (bmr = gemessener Grundumsatz aus dem neuesten Körperscan, sonst Mifflin-St Jeor aus dem Profil, sonst 1700).
- Ohne Gerätewert schätzen: `(MET − 1) × Gewicht_kg × Stunden` mit `moving_s` (sonst `elapsed_s`).
  MET-Tabelle als eigene kleine Datei (`server/lib/energy.js`), z. B. run 9.8, ride 7.5, gym/strength 5, walk 3.5,
  hike 6, swim 7, yoga 2.5, sonst 5. Gewicht: neuester Körperscan, sonst Profil, sonst 75.
- Bestehende Aktivitäten: einmal beim Start nachrechnen (Gerätewert per Regex aus dem Beschreibungstext „… kcal“ holen, wenn vorhanden).
- Bei geplanten Einheiten (`plan_sessions`) die kcal aus Sportart und geplanter Dauer schätzen (Dauer aus `details`, sonst `coach_profiles.session_min`).

## 2. Ernährungsziel im Profil
- Neue Spalte `coach_profiles.nutrition_goal TEXT` mit `'lose' | 'keep' | 'gain' | NULL`.
- Im Coach-Profil eine Auswahl „Gewicht: abnehmen / halten / zunehmen“ (beide Sprachen über `web/js/i18n.js`).

## 3. Schlüssel für HelloBroch
- Eigene Tabelle `link_keys (id, user_id, name, hash, created_at, last_used)`; Schlüssel = `shb_` + 32 Zeichen
  `randomBytes(24).toString('base64url')`, gespeichert wird nur der SHA-256-Hash (wie beim Feedback-Schlüssel in
  `server/routes/feedback.js`). Pro Benutzer höchstens ein Schlüssel `name='hellobroch'`; „Neu erstellen“ ersetzt den alten.
- Routen (mit normalem Login):
  - `POST /api/link/hellobroch/key` → `{ key, created_at }` (Schlüssel nur dieses eine Mal im Klartext)
  - `GET /api/link/hellobroch/key` → `{ exists, created_at, last_used }`
  - `DELETE /api/link/hellobroch/key` → widerrufen
- Oberfläche: unter **Mehr** ein Eintrag **„HelloBroch verbinden“**: kurzer Text, was geteilt wird (Körperdaten, Ziel,
  Trainings und geplante Einheiten mit Kalorien, nur lesend), Knopf „Schlüssel erstellen“, dann Schlüssel groß anzeigen mit
  „Kopieren“ und dem Hinweis: „In HelloBroch: Mehr → Haushalt → deine Person → Mit der Sport-App verbinden. Adresse: <diese Sport-Adresse>“.
  Danach „zuletzt benutzt …“ und „Trennen“. Deutsch und Englisch.

## 4. Die Schnittstelle für HelloBroch
`GET /api/link/hellobroch?from=YYYY-MM-DD&to=YYYY-MM-DD` mit `Authorization: Bearer shb_…`.
**Wichtig:** Diese Route braucht den Link-Schlüssel statt des normalen Logins. In `server/index.js` also **vor**
`app.use('/api', authenticate, …)` einhängen (so wie `feedback`), sonst kommt 401.
- Schlüssel prüfen (Hash vergleichen, `last_used` setzen), sonst `401 {"error":"invalid key"}`.
- `from`/`to` fehlen, ungültig oder Zeitraum > 62 Tage → `400`.
- Einfache Begrenzung: höchstens 60 Anfragen pro Stunde und Schlüssel (`server/lib/ratelimit.js`).
- Antwort genau so (fehlende Werte `null`, nichts erfinden):
```json
{
  "version": 1,
  "generated_at": "2026-12-11T10:00:00Z",
  "athlete": {
    "name": "Jonas", "sex": "m", "age": 36, "height_cm": 182, "weight_kg": 81.5,
    "bmr_kcal": 1820, "fat_pct": 17.1,
    "goal": "lose", "goals_text": "Halbmarathon unter 2 Stunden", "sports": ["run", "gym"]
  },
  "days": [
    { "date": "2026-12-10", "burned_kcal": 520, "planned_kcal": 0,
      "activities": [ { "sport": "run", "title": "Lockerer Lauf", "minutes": 45, "kcal": 520, "kcal_source": "device" } ],
      "planned": [ { "sport": "gym", "title": "Oberkörper", "minutes": 60, "kcal_est": 300 } ] }
  ]
}
```
Regeln:
- `sex`: `"m"`/`"f"`/`null` aus `coach_profiles.sex`. `age`: aus dem Geburtstag (`ageFrom`, siehe `server/coach/context.js`), sonst `coach_profiles.age`.
- `weight_kg`, `fat_pct`: neuester Körperscan (`body_scans`, `status='ok'`), sonst Profil. `bmr_kcal`: **nur** gemessen
  (Körperscan `bmr_kcal`), sonst `null` – HelloBroch rechnet dann selbst.
- `goal` = `nutrition_goal`; `goals_text` = `coach_profiles.goals`; `sports` = `coach_profiles.sports`.
- `days`: **jeder** Tag von `from` bis `to`, auch ohne Training. Datum = lokales Datum der Aktivität (`localDate(start_time, tz_offset_min)`).
- `burned_kcal` = Summe der **aktiven** kcal (siehe 1) aller Aktivitäten des Tages; `activities` listet sie
  (`minutes` gerundet aus `moving_s`/`elapsed_s`). Private Aktivitäten zählen mit (es sind die eigenen Daten).
- `planned_kcal`/`planned`: nur Tage ab heute; `plan_sessions` des Benutzers, die weder erledigt (`activity_id`) noch übersprungen (`skipped`) sind.
- Zahlen auf ganze kcal runden.

## 5. Tests und Doku
- Tests in `server/test/` (wie die bestehenden): Schlüssel erstellen/prüfen/widerrufen, 401 bei falschem Schlüssel, alle Tage
  im Zeitraum vorhanden, Gerätewert vs. Schätzung, Ruheanteil abgezogen, geplante Einheiten nur ab heute, erledigte/übersprungene nicht geplant.
- README: kurzer Abschnitt „HelloBroch“ (was geteilt wird, wie man verbindet).
- Danach committen und pushen; alle Tests müssen grün sein. Nicht releasen, das sage ich dir extra.

Zum Prüfen von HelloBroch-Seite: dort gibt es einen Test (`server/test/needs.test.ts`) und die Beschreibung
`docs/SPORT-SCHNITTSTELLE.md` im Repo `https://git.maidev.dk/marlo/hellobroch`.
