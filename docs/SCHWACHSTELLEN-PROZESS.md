# Interner Ablauf bei Schwachstellen und Sicherheitsvorfällen

Ergänzt die öffentliche [`SECURITY.md`](../SECURITY.md). Grundlage: Cyber Resilience Act (CRA, Verordnung (EU) 2024/2847). Die Meldepflichten nach Art. 14 gelten seit dem 11.09.2026. Rechtliche Details bitte im Zweifel prüfen lassen.

## Zuständigkeiten

| Rolle | Aufgabe | Person |
|---|---|---|
| Sicherheitsverantwortlich | nimmt Meldungen an, bewertet, entscheidet über Meldung an Behörden | *(eintragen)* |
| Vertretung | dasselbe bei Abwesenheit | *(eintragen)* |
| Technik | Analyse, Behebung, Deploy | *(eintragen)* |
| Kundenkommunikation | Information betroffener Tenants und Partner | *(eintragen)* |

Eingangskanäle: GitHub *Security → Report a vulnerability* (in den Repository-Einstellungen aktivieren) und info@aicono.org (Betreff beginnt mit `SECURITY:`). Beide Kanäle werktäglich prüfen.

## Ablauf

1. **Eingang bestätigen** (≤ 3 Werktage), Vorgang im privaten GitHub-Security-Advisory anlegen.
2. **Bewerten:** betroffene Komponente und Versionen, Schweregrad nach CVSS, Hinweise auf aktive Ausnutzung (Logs, Auffälligkeiten in der Datenbank, Meldungen Dritter).
3. **Wird die Lücke aktiv ausgenutzt oder liegt ein schwerwiegender Sicherheitsvorfall vor?** Dann gelten die Fristen unten, gerechnet ab Kenntnis.
4. **Beheben:** Fix entwickeln, Datenbankänderungen nur als Migration, Test im Staging, Live-Deploy. Wenn nötig, sofortige Schutzmaßnahme vor dem eigentlichen Fix (z. B. Funktion abschalten, Schlüssel rotieren).
5. **Informieren:** betroffene Tenants/Partner, Melder; Hinweis im Changelog bzw. in den Release-Hinweisen; Security Advisory veröffentlichen, ggf. CVE beantragen.
6. **Nachbereiten:** Ursache, Lehren, ggf. zusätzliche Prüfungen im CI.

## Meldefristen nach CRA (Art. 14)

Meldung über die zentrale Meldeplattform von ENISA an das zuständige CSIRT (in Deutschland das BSI).

| Fall | Frühwarnung | Meldung | Abschlussbericht |
|---|---|---|---|
| Aktiv ausgenutzte Schwachstelle | 24 Stunden | 72 Stunden | 14 Tage nach Verfügbarkeit einer Korrektur |
| Schwerwiegender Sicherheitsvorfall | 24 Stunden | 72 Stunden | 1 Monat |

Zusätzlich gilt die DSGVO: Betrifft ein Vorfall personenbezogene Daten, Meldung an die Datenschutzaufsicht innerhalb von 72 Stunden.

## Nachweise

- Softwarestückliste je Live-Release: GitHub *Releases* `live-<commit>` (Workflow `sbom.yml`).
- Sicherheitsrelevante Änderungen: `CHANGELOG.md`.
- Unterlagen zu Meldungen und Bewertungen aufbewahren (technische Dokumentation nach CRA: 10 Jahre).
