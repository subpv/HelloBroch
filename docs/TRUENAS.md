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
| Image repository | `ghcr.io/subpv/hellobroch` |
| Image tag | `latest` |
| Port | Container-Port `8080` → Host-Port `30091` (oder ein anderer freier Port) |
| Storage | Host Path: dein Dataset `/mnt/tank/apps/hellobroch` → Mount Path `/data` |
| Environment (optional) | `TZ` = `Europe/Berlin` |

Speichern. Danach `http://<NAS-IP>:30091` im Browser öffnen.
Beim ersten Öffnen legst du dein Konto an (das wird Admin). Die Familie bekommt ihre Konten unter **Mehr → Konten**.

### Oder per YAML (Apps → Discover Apps → ⋮ → Install via YAML)
```yaml
services:
  hellobroch:
    image: ghcr.io/subpv/hellobroch:latest
    ports:
      - "30091:8080"
    volumes:
      - /mnt/tank/apps/hellobroch:/data
    environment:
      TZ: Europe/Berlin
    restart: unless-stopped
```

Ist das Paket auf GitHub privat, musst du es einmal öffentlich machen
(GitHub → dein Profil → Packages → hellobroch → Package settings → Change visibility)
oder in TrueNAS unter **Apps → Configuration → Docker Registries** deinen GitHub-Zugang eintragen.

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
- **Android:** APK installieren (siehe [RELEASE.md](RELEASE.md)), anmelden. Die App verbindet sich von selbst mit `hellobroch.maidev.dk`.
- **Fedora:** `.rpm` aus dem GitHub-Release installieren:
  ```bash
  sudo dnf install ./HelloBroch-*.x86_64.rpm
  ```
  Anmelden, fertig. Danach lädt die Desktop-App die Oberfläche immer vom Server und ist damit automatisch aktuell.

Eine andere Adresse kannst du beim Anmelden unter „Server: … ändern“ eintragen. Ohne Verbindung zeigt die App
die zuletzt geladene Einkaufsliste, und Abgehaktes wird später gesendet.

## 5. Update
Wenn eine neue Version gebaut wurde (siehe [RELEASE.md](RELEASE.md)), in der TrueNAS-Shell:
```bash
sudo docker pull ghcr.io/subpv/hellobroch:latest
```
Dann die App in **Apps** einmal neu starten (oder bei der App auf **Update** klicken, wenn TrueNAS es anbietet).
- Browser und Desktop-App laden die neue Oberfläche von selbst.
- Android-Apps zeigen „Neue Version ist da“ → **Aktualisieren** tippen.

## 6. Sicherung
Mach Snapshots vom Dataset `hellobroch` (**Data Protection → Periodic Snapshot Tasks**). Darin steckt alles.
