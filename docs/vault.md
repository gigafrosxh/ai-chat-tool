# Lokaler Tresor

Der Tresor schützt die im Browser gespeicherte Arbeitskopie. Der Webserver liefert öffentliche statische Dateien aus. Die Daten bleiben im Browserprofil dieses Ursprungs. Anmeldung beim Anbieter und Entsperren des Arbeitsbereichs sind getrennte Vorgänge. Ein gemeinsames Benutzerverzeichnis oder eine Datenbank ist dafür nicht erforderlich.

Passkeys erfordern einen kompatiblen Browser und Authenticator mit WebAuthn-PRF. Bei der Einrichtung registriert der Browser einen ursprungsgebundenen Passkey. Beim Entsperren verlangt die App Benutzerverifikation am Gerät. Der für diesen Tresor abgeleitete PRF-Wert dient als AES-256-GCM-Schlüssel. Lediglich ein erfolgreiches WebAuthn-Dialogfenster genügt ohne den passenden Schlüssel nicht zum Lesen der Daten.

Für Geräte ohne PRF steht bei der Einrichtung ein Passwort-Tresor zur Wahl. Verwende eine lange zufällige Passphrase oder ein Passwort aus dem Passwortmanager. PBKDF2-HMAC-SHA-256 mit 600.000 Iterationen und einem zufälligen 256-Bit-Salt leitet den Schlüssel ab. Jeder Speichervorgang verwendet eine neue zufällige 96-Bit-Nonce. Ein Versionsvergleich unter einer Web Lock verhindert, dass parallel geöffnete Fenster neuere Daten unbemerkt überschreiben.

## Grenzen

- Dauerhaft dieselbe HTTPS-Domain verwenden. Ein anderer Ursprung oder ein anderes Browserprofil besitzt eine eigene Arbeitskopie. Alle Anwendungen derselben Origin teilen die Sicherheitsgrenze. Eine eigene Subdomain ohne fremde Skripte ist empfehlenswert.
- Ein verlorener Passkey oder ein vergessenes Passwort kann die Daten unwiederbringlich unzugänglich machen. Auch das Löschen der Browserdaten entfernt den Tresor. Eine reine Passkey-Synchronisation überträgt das verschlüsselte Browserprofil nicht.
- Der Tresor schützt ruhende Daten. Ein kompromittiertes Gerät, eine bösartige Browser-Erweiterung oder eingeschleuster JavaScript-Code können einen geöffneten Arbeitsbereich lesen. Die offiziellen CLI-Verläufe auf dem Gerät unterliegen weiterhin den Schutzmechanismen des Betriebssystems.
- Eine zentral verwaltete Anmeldung mit serverseitigen Sitzungen erfordert einen externen Identitätsdienst und eine geschützte Daten-API. Ein statischer Host kann die Auslieferung von HTML nicht durch clientseitige Funktionen sperren.

## Referenzen

- [WebAuthn Level 3, PRF-Erweiterung](https://www.w3.org/TR/webauthn-3/#prf-extension)
- [OWASP Password Storage Cheat Sheet, PBKDF2](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2)
- [Web Cryptography API, AES-GCM](https://www.w3.org/TR/WebCryptoAPI/#aes-gcm)
