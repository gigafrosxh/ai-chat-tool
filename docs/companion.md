# Live-Chats im Browser

Agentfolio kann direkt vom statischen helloly-Webspace mit den angemeldeten CLIs auf deinem eigenen Rechner chatten. Für diese optionale Funktion brauchst du Node.js 24 oder neuer, dieses Repository auf deinem Rechner und die offizielle CLI des gewünschten Anbieters im Suchpfad. Die Dateien in `dist/` gehören auf den Webspace. Der Companion läuft ausschließlich lokal.

1. Melde dich auf deinem Rechner in der offiziellen CLI an. Verwende für Codex `codex login`, für Claude Code `claude auth login`, für Gemini CLI `gemini` und dort das Google-Konto. Die Anmeldedaten bleiben bei der jeweiligen CLI.
2. Starte im lokalen Agentfolio-Repository den Companion mit der **genauen Origin deiner Seite** (ohne abschließenden Schrägstrich, auch bei Installation in einem Unterverzeichnis) und dem gewünschten Projektverzeichnis.

   ```sh
   node companion/server.mjs --origin https://agentfolio.example.at --project "/pfad/zum/projekt"
   ```

3. Öffne Agentfolio auf dieser Origin und gib den im Terminal angezeigten Kopplungscode im Verbindungsdialog ein. Der Browser kann zusätzlich die Erlaubnis für den lokalen Netzwerkzugriff anfordern. Lass das Terminal während der Sitzung geöffnet.
4. Zum Beenden drücke Strg+C. Der nächste Start erzeugt einen neuen Kopplungscode. Nach einem Neustart beginnen Live-Unterhaltungen mit einer neuen CLI-Sitzung. Bereits im Tresor gespeicherte Nachrichten bleiben lesbar.

Der Companion bindet ausschließlich an die Loopback-Adresse `127.0.0.1:43129`. Jede Anfrage benötigt passende Host- und Origin-Header und einen 256-Bit-Zufallscode. Der Browser kann kein Arbeitsverzeichnis vorgeben. Pro Prozess läuft höchstens eine Unterhaltung gleichzeitig, maximal 256 Sitzungen und 120 authentifizierte Anfragen pro Minute. Zur lokalen Entwicklung ist als Origin auch HTTP auf localhost erlaubt. Ein nicht erreichbarer Companion kann an verweigerten Browserberechtigungen oder einer Organisationsrichtlinie liegen. Die Desktop-App verwendet eine direkte lokale Verbindung.

Wähle ein vertrauenswürdiges Projekt und eine eigene HTTPS-Origin. Der oberhalb angegebene Ursprung darf im verbundenen Zustand Nachrichten an die angemeldete Anbieter-CLI übermitteln. Dabei können Kosten oder Kontingentverbrauch entstehen. Auf derselben Origin gehostete fremde Skripte oder Anwendungen teilen diese Berechtigung. Der Terminalcode ist privat.
