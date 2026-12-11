# HelloBroch – Konzept

Private App für die Familie: Wochenplan, Rezepte und Einkaufsliste, später verbunden mit der Sport-App
(`subpv/sport`) für den Kalorienbedarf und einem freiwilligen Essens-Tagebuch.
Hobbyprojekt, läuft auf dem eigenen TrueNAS SCALE, Apps für Android und Fedora (und Browser).

## Grundideen
- **Ein Server = ein Haushalt.** Konten zum Anmelden, **Personen** essen mit. Jedes Konto hat eine Person,
  Kinder ohne Handy sind Personen ohne Konto (man bewertet für sie mit).
- **Portionsgröße pro Person** (1 = Erwachsene, ½ = Kind, ¼ = Kleinkind …).
- **Pro Mahlzeit: wer isst mit?** Standard sind alle, die „normalerweise mitessen“. Partner weg → abwählen,
  Freunde kommen → Gäste dazu. Daraus ergeben sich die Portionen und damit die Einkaufsliste.
- **Bewertungen:** jede Person 😋 / 😐 / 🙅 pro Rezept. Vorschläge im Wochenplan sortieren danach, warnen bei
  „mag ich nicht“, Abneigungen und Allergien und meiden kürzlich Gegessenes.
- **Rezepte:** selbst anlegen oder per Link importieren (schema.org/Recipe auf fast allen Rezeptseiten).
  Zutaten als Text („200 g Mehl“), die App versteht deutsche Mengeneinheiten (g, kg, ml, l, EL, TL, Prise,
  Msp., Zehe, Bund, Dose, Packung, Becher, Glas, Scheibe …).
- **Einkaufsliste:** fasst gleiche Zutaten zusammen (g/kg, ml/l, Löffel, Stück), rundet Packungen auf,
  sortiert nach Supermarkt-Abteilung, lässt Vorrat (Salz, Öl …) weg, eigene Einträge, abhaken auch offline.
- **Updates wie bei juice:** Release-Workflow baut APK + Docker-Image; Android installiert Updates vom
  eigenen Server, Browser/Desktop laden die neue Oberfläche einfach neu.

## Stand
| Schritt | Inhalt | Stand |
|---|---|---|
| 1 | Server, Login, Haushalt/Personen, Rezepte (eigene + Import + Beispiele), Bewertungen, Update-Mechanik, TrueNAS | ✅ |
| 2 | Wochenplan mit „wer isst mit“ + Gäste, Einkaufsliste mit Vorrat, Abteilungen, offline abhaken | ✅ |
| 3 | Verbindung zur Sport-App: Kalorienbedarf pro Tag (Grundumsatz + Training, auch geplante Trainings), Vorschläge danach, größere Portion an Sporttagen | offen |
| 4 | Essens-Tagebuch (freiwillig): „gegessen“ antippen bei geplanten Gerichten, freie Einträge (Frühstück, Snacks) | offen |

## Schritt 3: Anbindung an Sport (Plan)
Sport (`subpv/sport`, Node/Express/SQLite, ebenfalls auf TrueNAS) hat schon:
- `coach_profiles`: Alter, Geschlecht, Gewicht, Größe → Grundumsatz (Mifflin-St Jeor)
- `body_scans`: gemessenes Gewicht und Grundumsatz (`bmr_kcal`)
- `activities`: Trainings mit Dauer, Distanz, Sportart
- `plan_sessions`: **geplante** Trainings der nächsten Tage (wichtig für die Essensplanung im Voraus)

Fehlt in Sport:
1. Spalte `calories_kcal` in `activities` (Garmin und Strava liefern Kalorien, sie landen bisher nur im Beschreibungstext),
   sonst Schätzung aus Sportart × Dauer × Gewicht (MET-Werte).
2. Endpunkt z. B. `GET /api/energy?from=YYYY-MM-DD&to=YYYY-MM-DD` → pro Tag `{ date, bmr, activeKcal, plannedKcal, totalKcal }`.

In HelloBroch: Person mit Sport-Konto verknüpfen (Sport-Adresse + Token), Tagesbedarf im Wochenplan anzeigen,
Portionsfaktor an Sporttagen erhöhen, Rezepte mit passenden Kalorien (und Protein) vorschlagen.
