# Schnittstelle Sport → HelloBroch (Version 1)

HelloBroch fragt Sport pro Person nach Körperdaten, Ziel und Trainings-Kalorien. Daraus rechnet HelloBroch den
Kalorienbedarf pro Tag und die Portionen; Claude in HelloBroch nutzt die Daten für den Wochenplan.
Die Verbindung geht nur in eine Richtung: HelloBroch liest, Sport schreibt nichts nach HelloBroch.

## Schlüssel
- In Sport erstellt jede Person ihren eigenen Schlüssel: **Mehr → HelloBroch verbinden → Schlüssel erstellen**.
- Format `shb_` + mindestens 16 Zeichen (Buchstaben, Ziffern, `-`, `_`), z. B. `shb_` + 32 Zeichen base64url.
- Sport speichert nur einen Hash, zeigt den Schlüssel einmal an und kann ihn widerrufen (dann antwortet Sport mit 401).
- Der Schlüssel erlaubt **nur** das Lesen der Daten unten, für genau diese Person.

## Anfrage
```
GET {sport}/api/link/hellobroch?from=YYYY-MM-DD&to=YYYY-MM-DD
Authorization: Bearer shb_…
```
HelloBroch fragt alle 30 Minuten `heute − 14 Tage` bis `heute + 14 Tage` ab (höchstens 62 Tage). Tage gelten in der
Zeitzone der Person (lokales Datum der Aktivität, wie Sport es auch sonst anzeigt).

## Antwort (200, JSON)
```json
{
  "version": 1,
  "generated_at": "2026-12-11T10:00:00Z",
  "athlete": {
    "name": "Jonas",
    "sex": "m",                 // "m" | "f" | null
    "age": 36,                  // aus dem Geburtstag, sonst aus dem Profil, sonst null
    "height_cm": 182,
    "weight_kg": 81.5,          // neuester Körperscan, sonst Profil
    "bmr_kcal": 1820,           // nur wenn GEMESSEN (Körperscan), sonst null – HelloBroch rechnet dann selbst
    "fat_pct": 17.1,
    "goal": "lose",             // "lose" | "keep" | "gain" | null (Gewichtsziel)
    "goals_text": "Halbmarathon unter 2 Stunden",
    "sports": ["run", "gym"]
  },
  "days": [
    {
      "date": "2026-12-10",
      "burned_kcal": 520,       // Summe der erledigten Trainings an diesem Tag, AKTIVE kcal (ohne Ruheumsatz)
      "planned_kcal": 0,        // geplante, noch nicht erledigte und nicht übersprungene Einheiten (nur heute und künftig)
      "activities": [ { "sport": "run", "title": "Lockerer Lauf", "minutes": 45, "kcal": 520, "kcal_source": "device" } ],
      "planned":    [ { "sport": "gym", "title": "Oberkörper", "minutes": 60, "kcal_est": 300 } ]
    }
  ]
}
```
- `days` enthält **jeden** Tag von `from` bis `to`, auch Tage ohne Training (dann 0 und leere Listen).
- **Aktive kcal:** Liefert Garmin/Strava Gesamt-kcal, den Ruheanteil abziehen: `kcal − bmr/1440 × Minuten`.
  Ohne Gerätewert schätzen: `(MET − 1) × Gewicht_kg × Stunden` (MET z. B. Laufen 9,8 · Rad 7,5 · Krafttraining 5 ·
  Gehen 3,5 · Wandern 6 · Schwimmen 7 · Yoga 2,5). `kcal_source`: `"device"` oder `"estimate"`.
- Fehlende Werte sind `null`, nie erfunden.

## Fehler
| Status | Bedeutung | HelloBroch zeigt |
|---|---|---|
| 401 | Schlüssel unbekannt oder widerrufen | „Sport kennt diesen Schlüssel nicht (mehr)“ |
| 400 | `from`/`to` fehlen oder Zeitraum > 62 Tage | Fehlermeldung |
| 404 | Sport-Version ohne diese Schnittstelle | „Update von Sport nötig“ |

HelloBroch prüft jede Zahl auf Plausibilität und ignoriert unbekannte Felder; neue Felder dürfen also dazukommen.
Ändert sich die Bedeutung eines Feldes, erhöht Sport `version`.

## In HelloBroch
- Verbinden: **Mehr → Haushalt → Person → Mit der Sport-App verbinden** (Adresse + Schlüssel).
- Code: `server/src/sport.ts` (Abruf, Prüfung), `app/src/shared/needs.ts` (Bedarf, Portionen), Test `server/test/needs.test.ts`.
- Rechnung: Grundumsatz (gemessen aus Sport oder Mifflin-St Jeor) × 1,4 Alltag + Training (vergangene Tage echt,
  heute erledigt + geplant, künftig geplant) − 400 bei Ziel abnehmen / + 300 bei zunehmen. Abendessen ≈ 35 % davon.
