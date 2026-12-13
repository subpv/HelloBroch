# Neue Version veröffentlichen

Das Repo liegt auf Gitea: https://git.maidev.dk/marlo/hellobroch
Die Android-App verteilt der **BrochStore** (https://store.maidev.dk); die Handys aktualisieren sich darüber von selbst.

## Einmalig: Secrets
Die Secrets liegen auf Benutzer-Ebene in Gitea (**Einstellungen → Actions → Secrets**) und gelten für alle deine Repos:

| Secret | Inhalt |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Signierschlüssel (Keystore), base64-kodiert |
| `ANDROID_KEYSTORE_PASSWORD` | Passwort des Keystores (= Passwort des Schlüssels) |
| `ANDROID_KEY_ALIAS` | `apps` |
| `RELEASE_TOKEN` | Gitea-Zugangsschlüssel zum Hochladen von Release und Image |

Der Schlüssel darf sich ab jetzt **nie mehr ändern**, sonst müssen alle die App deinstallieren und neu installieren.
Den Paketnamen `dk.maidev.hellobroch` nie ändern.

## Jedes Mal: Release
Auf deinem Rechner im Repo-Ordner, Versionsnummer jedes Mal höher (erste Gitea-Version: `v1.0.0`):
```bash
git tag -a v1.0.3 -m "- was neu ist

English:
- what's new"
```
```bash
git push origin v1.0.3
```
Oder ohne Kommandozeile: Gitea → Repo → **Releases → Tags → Neuer Tag** (mit Nachricht).

Die Nachricht des Tags wird zu den Release-Notizen im BrochStore: oben Deutsch, dann eine Zeile `English:` und
darunter dasselbe auf Englisch. Der Store zeigt jedem nur seine Sprache.
Die Store-Texte stehen in `store/` (Deutsch: `store.json`, `description.md`; Englisch: `"en"` in `store.json`, `description.en.md`).

Der Workflow `store-release` baut dann (ca. 10–15 Minuten):
- die signierte APK am Gitea-Release (der BrochStore holt sie von dort),
- das Server-Image `git.maidev.dk/marlo/hellobroch:latest` und `:<version>`.

Danach auf TrueNAS das neue Image holen (siehe [TRUENAS.md](TRUENAS.md#5-update)).

Die Versionsnummer der Android-App ergibt sich aus dem Tag: `v1.2.3` → `versionCode` 10203.

## Desktop-Installer (Fedora)
Nur nötig beim ersten Mal und wenn sich die Desktop-Hülle (`app/src-tauri`) ändert:
Gitea → **Actions → Desktop-Apps → Run workflow** mit der Versionsnummer eines vorhandenen Releases (ohne `v`).
Das `.rpm` und das AppImage landen am Release. (Einen Windows-Installer baut der Gitea-Runner nicht.)

## Weitere Workflows
- `checks.yml`: bei jedem Push Tests, Oberfläche und eine Android-Test-APK bauen.
- `edge-image.yml`: bei jedem Push das Test-Image `git.maidev.dk/marlo/hellobroch:edge`.
