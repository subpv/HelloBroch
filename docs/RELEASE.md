# Neue Version veröffentlichen

## Einmalig: Signierschlüssel für die Android-App
Android installiert ein Update nur, wenn es mit **demselben Schlüssel** signiert ist wie die installierte App.
Den Schlüssel erzeugst du einmal und speicherst ihn als GitHub-Secret. **Nie ändern und nie verlieren**, sonst
müssen alle die App deinstallieren und neu installieren.

Auf einem Rechner mit Java (z. B. Fedora: `sudo dnf install java-21-openjdk-headless`):
```bash
keytool -genkeypair -v -storetype pkcs12 -keystore hellobroch-release.jks -alias hellobroch -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=HelloBroch"
```
Es fragt nach einem Passwort: merk es dir (Passwort-Manager).

```bash
base64 -w0 hellobroch-release.jks > keystore.txt
```

Auf GitHub: **subpv/HelloBroch → Settings → Secrets and variables → Actions → New repository secret**
- `ANDROID_KEYSTORE_BASE64` = Inhalt von `keystore.txt`
- `ANDROID_KEYSTORE_PASSWORD` = dein Passwort

Die Datei `hellobroch-release.jks` an einem sicheren Ort aufheben und `keystore.txt` löschen.

## Jedes Mal: Release
1. GitHub → **Actions → Release → Run workflow** → Version eintragen, z. B. `0.2.0` → **Run**.
2. Nach ca. 10 Minuten gibt es:
   - das Docker-Image `ghcr.io/subpv/hellobroch:latest` (mit der neuen APK darin),
   - die APK zusätzlich unter **Releases** zum Herunterladen.
3. Auf TrueNAS das Image ziehen und die App neu starten (siehe [TRUENAS.md](TRUENAS.md#5-update)).

Die Android-App erstinstallieren: APK aus dem Release aufs Handy laden und öffnen
(einmal „Installation aus dieser Quelle erlauben“). Alle weiteren Updates installiert die App selbst vom Server.

## Desktop-Installer (Fedora, Windows)
Nur nötig beim ersten Mal und wenn sich die Desktop-Hülle (`app/src-tauri`) ändert:
**Actions → Desktop-Apps → Run workflow** mit derselben Versionsnummer. Das `.rpm`, das AppImage und die `.exe` landen im Release.
