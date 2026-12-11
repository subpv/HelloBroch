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
| 3 | Verbindung zur Sport-App: Kalorienbedarf pro Tag (Grundumsatz + Training, auch geplante Trainings), Portionen nach Bedarf, Claude plant die Woche und schätzt Nährwerte | ✅ HelloBroch-Seite fertig; Sport braucht noch das Gegenstück (`docs/SPORT-PROMPT.md`) |
| 4 | Essens-Tagebuch (freiwillig): „gegessen“ antippen bei geplanten Gerichten, freie Einträge (Frühstück, Snacks) | offen |

## Schritt 3: Anbindung an Sport und Claude
- **Schnittstelle:** `docs/SPORT-SCHNITTSTELLE.md`. HelloBroch holt pro Person mit einem Schlüssel aus Sport alle 30 Minuten
  Körperdaten, Ziel, erledigte und geplante Trainings mit Kalorien (14 Tage zurück und voraus).
- **Bedarf und Portionen** (`app/src/shared/needs.ts`, vom Server und der App benutzt): Grundumsatz (gemessen oder Mifflin-St Jeor)
  × Alltag + Training ± Ziel; Kinder nach Alters-Richtwert. Portion = Anteil der Mahlzeit ÷ kcal des Rezepts, begrenzt auf
  ±⅓ um den üblichen Hunger. Schalter „Portionen nach Bedarf“ unter Mehr → Claude; aus = feste Portionsgrößen.
  Die Einkaufsliste rechnet mit denselben Portionen.
- **Claude** (`server/src/claude.ts`, `ai.ts`): wie in Sport über das Claude-Code-Programm mit `CLAUDE_CODE_OAUTH_TOKEN`
  (Abo, kein API-Schlüssel), Aufrufe nacheinander, als Hintergrund-Aufgabe mit Abfrage (`/api/ai/jobs/:id`).
  Schätzt Nährwerte neuer/geänderter Rezepte von selbst; schlägt freie Tage im Wochenplan vor
  (Allergie-/Ernährungs-Konflikte sind vorher aussortiert, die Portionen rechnet die App). `HB_CLAUDE=mock` zum Testen.
