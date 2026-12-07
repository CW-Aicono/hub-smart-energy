# Sicherheitsrichtlinie / Security Policy

*English version below.*

## Schwachstelle melden

Bitte melden Sie Sicherheitslücken **nicht** über öffentliche GitHub-Issues, Diskussionen oder Pull Requests.

Melden Sie sie vertraulich auf einem dieser Wege:

1. **GitHub:** Reiter *Security* → *Report a vulnerability* (private Meldung, nur für die Maintainer sichtbar).
2. **E-Mail:** info@aicono.org mit dem Betreff `SECURITY: <Kurzbeschreibung>`.

Hilfreich sind:

- betroffene Komponente (Web-App, Backend-Funktion, OCPP-Server, Loxone-Worker, Home-Assistant-Add-on, Gateway) und Version (sichtbar unter „Hilfe“ → Versionshistorie),
- Schritte zum Nachvollziehen, ggf. Beispielanfrage oder Proof of Concept,
- Einschätzung der Auswirkung (z. B. Zugriff auf Daten anderer Tenants),
- ob die Lücke bereits öffentlich bekannt ist oder ausgenutzt wird.

## Unser Vorgehen

| Schritt | Frist |
|---|---|
| Eingangsbestätigung | innerhalb von 3 Werktagen |
| Erste Bewertung (Schweregrad nach CVSS) | innerhalb von 10 Werktagen |
| Behebung kritischer und hoher Lücken | so schnell wie möglich, Ziel 30 Tage |
| Behebung mittlerer und niedriger Lücken | im regulären Release-Zyklus |

Wir halten Sie über den Stand auf dem Laufenden, stimmen den Zeitpunkt einer Veröffentlichung mit Ihnen ab (koordinierte Offenlegung, in der Regel spätestens 90 Tage nach Meldung) und nennen Sie auf Wunsch in den Release-Hinweisen.

Aktiv ausgenutzte Schwachstellen und schwerwiegende Sicherheitsvorfälle melden wir gemäß Cyber Resilience Act (Verordnung (EU) 2024/2847) an die zuständigen Stellen und informieren betroffene Kunden.

## Unterstützte Versionen

Sicherheitsupdates erhält die jeweils aktuelle Version der gehosteten AICONO-Plattform. Lokale Komponenten (Home-Assistant-Add-on, Gateway-Worker, AICONO-OS) erhalten Updates in ihrer jeweils neuesten Version; bitte halten Sie diese aktuell.

| Komponente | Unterstützt |
|---|---|
| AICONO EMS (gehostet), aktuelle Version | ✅ |
| Ältere Versionen der gehosteten Plattform | ❌ (werden automatisch aktualisiert) |
| Home-Assistant-Add-on / Gateway-Worker, neueste Version | ✅ |
| Ältere Versionen lokaler Komponenten | ❌ bitte aktualisieren |

## Geltungsbereich

**Im Geltungsbereich:** dieses Repository, die gehostete Plattform unter `*.aicono.org`, Backend-Funktionen, OCPP-Server, Loxone-/Gateway-Worker, das Home-Assistant-Add-on.

**Nicht im Geltungsbereich:** Denial-of-Service- und Lasttests, Social Engineering, physische Angriffe, Lücken in Diensten Dritter (bitte direkt beim Anbieter melden), automatisierte Scanner-Ergebnisse ohne nachgewiesene Auswirkung.

## Regeln für Tests

Testen Sie nur mit eigenen Konten und Daten. Greifen Sie nicht auf Daten anderer Tenants zu, verändern oder löschen Sie keine Daten und schalten Sie keine angebundenen Geräte (Ladestationen, Miniserver, Speicher). Wer sich an diese Regeln hält und Lücken vertraulich meldet, wird von uns nicht rechtlich verfolgt.

## Softwarestückliste (SBOM)

Zu jedem Live-Release wird eine Softwarestückliste im CycloneDX-Format erzeugt und unter *Releases* (`live-<commit>`) abgelegt.

---

## Reporting a vulnerability (English)

Please do **not** report security issues through public GitHub issues, discussions or pull requests. Report them privately:

1. **GitHub:** *Security* tab → *Report a vulnerability*.
2. **Email:** info@aicono.org with the subject `SECURITY: <short description>`.

Please include the affected component and version, steps to reproduce, the expected impact and whether the issue is already public or exploited.

**Our process:** acknowledgement within 3 business days, initial assessment (CVSS) within 10 business days, fixes for critical/high issues as fast as possible (target 30 days). We coordinate disclosure with you (usually no later than 90 days after the report) and credit you if you wish. Actively exploited vulnerabilities and severe incidents are reported to the competent authorities as required by the EU Cyber Resilience Act.

**Supported versions:** the current version of the hosted platform and the latest version of local components (Home Assistant add-on, gateway worker, AICONO OS).

**Scope:** this repository, the hosted platform at `*.aicono.org`, backend functions, OCPP server, Loxone/gateway workers and the Home Assistant add-on. Out of scope: DoS/load testing, social engineering, physical attacks, third-party services and unverified scanner output.

**Testing rules:** use only your own accounts and data, do not access other tenants' data, do not modify or delete data and do not operate connected devices. We will not pursue legal action against researchers who follow these rules and report privately.

**SBOM:** a CycloneDX software bill of materials is published with every live release under *Releases* (`live-<commit>`).
