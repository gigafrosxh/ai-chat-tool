# macOS-Release

Die DMG aus v0.1.3 enthält eine App ohne Developer-ID-Signatur und ohne Apple-Notarisierung. Der damalige Starttest hat die App direkt aus dem eingehängten Image gestartet. Gatekeeper bewertet einen Browserdownload zusätzlich. Die Webversion ist für macOS sofort verfügbar.

## GitHub Actions einrichten

Für Releases außerhalb des Mac App Store benötigt der Repository-Inhaber einen aktiven Apple Developer Account, ein **Developer ID Application**-Zertifikat mit privatem Schlüssel und einen **App Store Connect Team API Key** für die Notarisierung. GitHub speichert die Werte unter **Settings → Secrets and variables → Actions → New repository secret**.

| Secret                 | Inhalt                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `MAC_CSC_LINK`         | Base64-kodierte, passwortgeschützte PKCS#12-Datei mit Zertifikat und privatem Schlüssel |
| `MAC_CSC_KEY_PASSWORD` | Passwort der PKCS#12-Datei                                                              |
| `MAC_APPLE_API_KEY_P8` | Vollständiger Inhalt der privaten Team-API-Schlüsseldatei                               |
| `MAC_APPLE_API_KEY_ID` | ID des API-Schlüssels                                                                   |
| `MAC_APPLE_API_ISSUER` | Issuer-ID aus App Store Connect                                                         |

Nach dem Hinterlegen der Secrets kann ein neuer SemVer-Tag erstellt werden. Die Release-CI prüft die Developer-ID-Signatur, das angeheftete Notarisierungsticket, Gatekeeper und den Programmstart am tatsächlich erzeugten DMG-Inhalt. Anschließend prüft sie die veröffentlichungsfertigen Assets anhand der SHA-256-Prüfsummen.

- [Apple Developer ID](https://developer.apple.com/developer-id/)
- [Apple-Notarisierung](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)
