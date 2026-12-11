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
| Port | Container-Port `8080` → Host-Port `30090` (oder ein anderer freier Port) |
| Storage | Host Path: dein Dataset `/mnt/tank/apps/hellobroch` → Mount Path `/data` |
| Environment (optional) | `TZ` = `Europe/Berlin` |

Speichern. Danach `http://<NAS-IP>:30090` im Browser öffnen.
Beim ersten Öffnen legst du dein Konto an (das wird Admin). Die Familie bekommt ihre Konten unter **Mehr → Konten**.

### Oder per YAML (Apps → Discover Apps → ⋮ → Install via YAML)
```yaml
services:
  hellobroch:
    image: ghcr.io/subpv/hellobroch:latest
    ports:
      - "30090:8080"
    volumes:
      - /mnt/tank/apps/hellobroch:/data
    environment:
      TZ: Europe/Berlin
    restart: unless-stopped
```

Ist das Paket auf GitHub privat, musst du es einmal öffentlich machen
(GitHub → dein Profil → Packages → hellobroch → Package settings → Change visibility)
oder in TrueNAS unter **Apps → Configuration → Docker Registries** deinen GitHub-Zugang eintragen.

## 3. Apps verbinden
- **Browser:** `http://<NAS-IP>:30090`
- **Android:** APK installieren (siehe [RELEASE.md](RELEASE.md)), beim ersten Start die Adresse eingeben, z. B. `192.168.1.20:30090`.
- **Fedora:** `.rpm` aus dem GitHub-Release installieren:
  ```bash
  sudo dnf install ./HelloBroch-*.x86_64.rpm
  ```
  Beim ersten Start die Server-Adresse eingeben. Danach lädt die Desktop-App die Oberfläche immer vom Server und ist damit automatisch aktuell.

Von unterwegs (z. B. im Supermarkt ohne WLAN) erreichst du den Server nur, wenn er von außen erreichbar ist,
z. B. über Tailscale oder einen Cloudflare-Tunnel wie bei deinen anderen Apps. Ohne Verbindung zeigt die App
die zuletzt geladene Einkaufsliste, und Abgehaktes wird später gesendet.

## 4. Update
Wenn eine neue Version gebaut wurde (siehe [RELEASE.md](RELEASE.md)), in der TrueNAS-Shell:
```bash
sudo docker pull ghcr.io/subpv/hellobroch:latest
```
Dann die App in **Apps** einmal neu starten (oder bei der App auf **Update** klicken, wenn TrueNAS es anbietet).
- Browser und Desktop-App laden die neue Oberfläche von selbst.
- Android-Apps zeigen „Neue Version ist da“ → **Aktualisieren** tippen.

## 5. Sicherung
Mach Snapshots vom Dataset `hellobroch` (**Data Protection → Periodic Snapshot Tasks**). Darin steckt alles.
