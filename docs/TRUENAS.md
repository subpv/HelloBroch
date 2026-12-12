# HelloBroch auf TrueNAS SCALE einrichten

Du brauchst TrueNAS SCALE 24.10 „Electric Eel“ oder neuer (Apps laufen dort mit Docker).

## 1. Dataset anlegen
**Storage → Datasets → Add Dataset**, z. B. `tank/apps/hellobroch`.
Darin liegen die Datenbank und die Rezeptfotos. Es bleibt klein.

## 2. App anlegen
**Apps → Discover Apps → Custom App** (oder „Install via YAML“, siehe unten):

| Feld | Wert |
|---|---|
| Application name | `hellobroch` |
| Image repository | `git.maidev.dk/marlo/hellobroch` |
| Image tag | `latest` |
| Port | Container-Port `8080` → Host-Port `30091` (oder ein anderer freier Port) |
| Storage | Host Path: dein Dataset `/mnt/tank/apps/hellobroch` → Mount Path `/data` |
| Environment (optional) | `TZ` = `Europe/Berlin`, `CLAUDE_CODE_OAUTH_TOKEN` = dein Claude-Schlüssel (siehe Abschnitt 7) |

Speichern. Danach `http://<NAS-IP>:30091` im Browser öffnen.
Beim ersten Öffnen legst du dein Konto an (das wird Admin). Die Familie bekommt ihre Konten unter **Mehr → Konten**.

### Oder per YAML (Apps → Discover Apps → ⋮ → Install via YAML)
```yaml
services:
  hellobroch:
    image: git.maidev.dk/marlo/hellobroch:latest
    ports:
      - "30091:8080"
    volumes:
      - /mnt/tank/apps/hellobroch:/data
    environment:
      TZ: Europe/Berlin
      CLAUDE_CODE_OAUTH_TOKEN: ""   # optional, siehe Abschnitt 7
    restart: unless-stopped
```

Ist das Paket in Gitea privat, trag in TrueNAS unter **Apps → Configuration → Docker Registries** deinen
Gitea-Zugang ein (URI `git.maidev.dk`, Benutzer `marlo`, als Passwort einen Gitea-Zugangsschlüssel mit Leserecht für Pakete).

## 3. Von außen erreichbar: hellobroch.maidev.dk
Wie bei juice über deinen Cloudflare-Tunnel:
**Cloudflare Zero Trust → Networks → Tunnels → dein Tunnel → Public hostname → Add**
- Subdomain `hellobroch`, Domain `maidev.dk`
- Service `HTTP` → `<NAS-IP>:30091`

(Läuft `cloudflared` als TrueNAS-App, die NAS-IP nehmen, nicht `localhost`.)
Kein Cloudflare Access davorschalten: die Apps können diese Anmeldung nicht. HelloBroch hat eigene Konten.
Danach `https://hellobroch.maidev.dk` öffnen und das erste Konto anlegen.

## 4. Apps verbinden
- **Browser:** `https://hellobroch.maidev.dk` (im Heimnetz geht auch `http://<NAS-IP>:30091`)
- **Android:** im BrochStore (https://store.maidev.dk) installieren, anmelden. Die App verbindet sich von selbst mit `hellobroch.maidev.dk`.
- **Fedora:** `.rpm` aus dem Release auf https://git.maidev.dk/marlo/hellobroch/releases installieren:
  ```bash
  sudo dnf install ./HelloBroch-*.x86_64.rpm
  ```
  Anmelden, fertig. Danach lädt die Desktop-App die Oberfläche immer vom Server und ist damit automatisch aktuell.

Eine andere Adresse kannst du beim Anmelden unter „Server: … ändern“ eintragen. Ohne Verbindung zeigt die App
die zuletzt geladene Einkaufsliste, und Abgehaktes wird später gesendet.

## 5. Update
Wenn eine neue Version gebaut wurde (siehe [RELEASE.md](RELEASE.md)), in der TrueNAS-Shell:
```bash
sudo docker pull git.maidev.dk/marlo/hellobroch:latest
```
Dann die App in **Apps** einmal neu starten (oder bei der App auf **Update** klicken, wenn TrueNAS es anbietet).
- Browser und Desktop-App laden die neue Oberfläche von selbst.
- Die Android-App aktualisiert der BrochStore.

## 6. Sicherung
Mach Snapshots vom Dataset `hellobroch` (**Data Protection → Periodic Snapshot Tasks**). Darin steckt alles.

## 7. Claude einschalten (Wochenplan-Vorschläge, Nährwerte)
HelloBroch nutzt dein normales Claude-Abo (Pro oder Max), genau wie Sport: kein API-Schlüssel, keine Extrakosten.
Die Anfragen zählen zu deinem normalen Claude-Limit.

1. Am PC mit installiertem Claude Code im Terminal:
   ```bash
   claude setup-token
   ```
   Im Browser anmelden. Danach steht ein langer Schlüssel da, der mit `sk-ant-oat` anfängt. Kopieren.
   (Du kannst denselben Schlüssel wie bei Sport nehmen.) Wie ein Passwort behandeln.
2. TrueNAS → **Apps** → `hellobroch` → **Edit** → bei **Environment** hinzufügen:
   `CLAUDE_CODE_OAUTH_TOKEN` = der Schlüssel. Speichern, die App startet neu.
3. Beim ersten Start lädt HelloBroch das Claude-Programm (ca. 300 MB) in dein Dataset (`claude-cli`), das dauert
   ein paar Minuten („wird eingerichtet …“). Danach steht in HelloBroch unter **Mehr → Claude** „bereit“.
   Bei jedem Neustart wird es von selbst aktualisiert.

Optional: `CLAUDE_MODEL` = `opus` (gründlicher, braucht mehr vom Limit; Standard ist `sonnet`).
Ohne Schlüssel läuft alles andere ganz normal, nur ohne Claude.

## 8. Sport verbinden
Jede Person verbindet sich selbst: in **Sport** unter **Mehr → HelloBroch verbinden** einen Schlüssel erstellen,
dann in **HelloBroch** unter **Mehr → Haushalt → Person → Mit der Sport-App verbinden** die Sport-Adresse und den
Schlüssel einfügen. Dafür braucht Sport ein Update (Prompt dafür: [SPORT-PROMPT.md](SPORT-PROMPT.md)).
Der HelloBroch-Server muss die Sport-Adresse erreichen können (z. B. `https://sport.maidev.dk`).
