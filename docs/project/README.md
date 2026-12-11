# Projektauftrag und Abnahme

Agentfolio bündelt die Arbeit mit Codex, Claude und Gemini für Personen, die mehrere Projekte mit unterschiedlichen Agenten bearbeiten. Sie sollen sehen, welcher Agent zuletzt woran gearbeitet hat, Entscheidungen in laufenden Chats treffen und den Verbrauch nachvollziehen können.

## Lieferumfang und Grenzen

- Der helloly-Webspace liefert statische Dateien über HTTPS aus. Der lokale Client übernimmt Aufgaben, die Zugriff auf die installierten Anbieterprogramme und deren autorisierte Sitzungen erfordern.
- Die Oberfläche zeigt Projektverlauf, Kostenäquivalente und Aktivität. API-Preis, Wechselkurs und Tokenquelle müssen nachvollziehbar sein. Ein Abopreis lässt sich aus einem Tokenverbrauch allein nicht bestimmen.
- Der Auftraggeber priorisiert Produktumfang und Budget. Mitwirkende dokumentieren Änderungen, führen Prüfungen aus und verknüpfen Pull Requests mit Issues. Die Release-Verantwortlichen kontrollieren Pakete und veröffentlichen die freigegebene Version.
- Nutzerkonten, echte Projektverläufe und Schlüssel bleiben außerhalb öffentlicher Testdaten. Für Abnahmeszenarien dienen synthetische Projekte.

## Meilensteine

| Ziel                                                             | Abnahme                                                                                                    |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [v0.1.0](https://github.com/gigafrosxh/ai-chat-tool/milestone/1) | Weboberfläche, Agentenzugriff und reproduzierbare Pakete anhand der Issues 1 bis 3 prüfen.                 |
| [v0.2.0](https://github.com/gigafrosxh/ai-chat-tool/milestone/2) | Echte Konten mit Freigabe prüfen, Betriebssystemtests und Signierung anhand der Issues 4 und 5 bearbeiten. |

Zeitpunkte richten sich nach bestandenen Prüfungen. Fehler erhalten Patchversionen, rückwärtskompatible Funktionen Minorversionen, inkompatible Änderungen werden vorab im Changelog erklärt. Vor 1.0 kann eine neue Minorversion das Datenformat ändern. Jede Änderung am Speicherformat braucht einen Migrationstest mit einer früheren Datei.

## Aufgabenfluss und Definition of Done

Die [Issues](https://github.com/gigafrosxh/ai-chat-tool/issues) führen den Backlog. Jedes aktive Issue hat ein Ziel, überprüfbare Kriterien, einen Meilenstein und genau eines der vier Statuslabels. Neue Arbeit beginnt unter „geplant“, eine verantwortliche Person übernimmt sie unter „in Arbeit“. Ein Pull Request mit Prüfnachweis verschiebt sie nach „Prüfung“. Nach Abnahme folgen „erledigt“ und das Schließen des Issues. Neue Anforderungen können diesen Ablauf jederzeit durchlaufen.

Pro Lieferung gelten die Abnahmekriterien des Issues. Wiederkehrende Kriterien sind funktionierender Standardpfad, sinnvoller Fehlerzustand, angemessene automatisierte Prüfungen und aktualisierte Hinweise zu Datenschutz, Bedienung oder Migration. Eine Releaseabnahme umfasst zusätzlich Build, Formatprüfung, Tests, Prüfsummen, einen Startversuch je Zielplattform und die Sichtkontrolle der veröffentlichten Assets. Fehlende Nachweise bleiben als offene Aufgaben sichtbar. Releaseabschluss und Produktende sind unabhängig.

## GitHub Projects

Die vorhandenen Issues und Meilensteine sind auch ohne Projects nutzbar. Zur Einrichtung eines nativen Boards braucht der ausführende Account Schreibzugriff auf persönliche GitHub Projects. Mit einem dafür angemeldeten GitHub CLI genügt aus dem Checkout:

```sh
bash docs/project/sync-board.sh
```

Das Skript verknüpft das Projekt mit dem Repository und ergänzt fehlende Issues. In GitHub unter **Projects → Agentfolio · Produktentwicklung → New view → Board** eine Ansicht anlegen und nach **Status** gruppieren. Die Statuswerte im Board bei der Triage zusammen mit den Issue-Labels pflegen. Das Skript überschreibt bestehende Ansichten und Statuswerte nicht.

[GitHub Projects – Boardansicht](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/customizing-the-board-layout)
