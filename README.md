# Agentfolio

Ein deutschsprachiger Arbeitsbereich für Projektchats mit Codex, Claude und Gemini. Die Weboberfläche läuft als statische Website. Für Gespräche mit den Agenten gibt es eine Desktop-Version, die die lokal installierten Anbieterprogramme verwendet.

## Lokal entwickeln

Voraussetzungen sind Node.js 24 und npm. Im Projektverzeichnis:

```sh
npm ci
npm run dev
```

Der Entwicklungsserver zeigt die Webversion auf Port 3000. Für die Desktop-Version zuerst `npm run build` und dann `npm start` ausführen. Für einen Beitrag `npm run format` und `npm run check` ausführen.

## Bei Helloly veröffentlichen

1. Mit `npm run build` den Ordner `dist/` erzeugen.
2. Dessen **Inhalt** per SFTP oder Dateimanager in das gewünschte Webverzeichnis laden. HTML, JavaScript und CSS müssen mit dem passenden MIME-Typ ausgeliefert werden.
3. Die Seite über HTTPS aufrufen. Für den lokalen Tresor dauerhaft denselben Hostnamen verwenden. Beim Wechsel der Domain ändern sich Browser-Speicher und Passkey-Zuordnung.
4. Eine sensible Installation auf einer eigenen Subdomain ohne weitere Anwendungen oder fremde Skripte betreiben. Der Browser trennt Speicher nach Herkunft, nicht nach Verzeichnis.

Nur die erzeugten Webdateien gehören auf den Webspace. Die Webversion benötigt weder einen API-Server noch eine Datenbank. Browserprofile und Geräte haben jeweils eigene Arbeitsbereiche. Wer später synchronisieren möchte, kann einen externen Dienst wie Supabase mit Passkey-fähigem Identitätsanbieter, benutzerbezogenen Zugriffsregeln und ausschließlich verschlüsselten Nutzdaten ergänzen. Das wäre ein eigener Entwicklungsschritt.

## Mit einem Agenten arbeiten

Installiere die gewünschte offizielle CLI und melde dich im Terminal nach Anleitung des Anbieters an. Starte Agentfolio Desktop mit Zugriff auf diese Installation. Wähle einen Projektordner und den Agenten. Für die Anbieter gelten die jeweiligen Konto-, Modell- und Nutzungslimits. Das Anmelden bei einer CLI gewährt keinen allgemeinen Exportzugriff auf ChatGPT-, Claude.ai- oder Gemini-Webunterhaltungen.

- [Codex CLI und Authentifizierung](https://developers.openai.com/codex/auth/)
- [Claude Code – Anmeldung](https://code.claude.com/docs/en/authentication)
- [Gemini CLI – Anmeldung](https://geminicli.com/docs/get-started/authentication/)

Die angezeigten API-Gegenwerte sind Schätzungen anhand gemeldeter Token, hinterlegter Modellpreise und eines Wechselkurses. Abonnementpreis, Freikontingente, Steuern, Zusatzwerkzeuge und Rechnungsdaten können abweichen. Vor einem Preisvergleich die zum Modell und Tokenkontext passenden Tarife prüfen.

- [OpenAI-Preise](https://openai.com/api/pricing/)
- [Anthropic-Preise](https://platform.claude.com/docs/en/about-claude/pricing)
- [Gemini-Preise](https://ai.google.dev/gemini-api/docs/pricing)

## Projekt und Auslieferung

Projektauftrag, Planung und Präsentation liegen unter [docs/project](docs/project/). GitHub Issues halten neue Anforderungen fest. Versionierte Änderungen durchlaufen Formatprüfung, Tests und Build. Der Release-Workflow erzeugt die Installationsdateien auf den jeweiligen Zielplattformen. Ein heruntergeladenes Paket sollte anhand der zum Release veröffentlichten Prüfsumme geprüft werden.

Zugangsdaten, private Chatverläufe und exportierte Nutzerdaten gehören weder in Commits noch in Issues oder Build-Artefakte. Sicherheitsprobleme bitte über eine private Meldemöglichkeit des Repository-Eigentümers melden.

### Live-Chats im Browser

Alternativ zur Desktop-App kannst du auf deinem eigenen Rechner den Companion aus diesem Repository mit Node.js 24 starten. Verwende den tatsächlichen HTTPS-Ursprung deiner Website und den absoluten Pfad zum gewünschten Projekt.

```sh
node companion/server.mjs --origin https://agentfolio.example.org --project "/absoluter/pfad/zum/projekt"
```

Gib den im Terminal ausgegebenen Kopplungscode in den Einstellungen der geöffneten Website ein. Erlaube auf Nachfrage im Browser den Zugriff auf das lokale Netzwerk. Das Terminal bleibt während des Chats geöffnet. Bei Browsern, die den Zugriff von einer HTTPS-Seite auf Loopback sperren, steht die Desktop-App zur Verfügung.
