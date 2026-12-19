# Versionshinweise

## v1.72.0 – 19.12.2026
- Rechte aus Paketen: Welche Module ein Tenant sieht, ergibt sich nur noch aus der Basis, den gebuchten Paketen, gebuchten Einheiten (Ladepunkt, weitere Liegenschaft, Remote-Support) und Einzelfreischaltungen. Die Ein/Aus-Schalter je Modul gibt es nicht mehr.
- Im Kundendetail zeigt „Rechte aus Paketen“ je Modul, woher das Recht kommt, und bei befristeten Verträgen „Gültig bis“. Endet ein Vertrag, enden die Rechte von selbst.
- Bestandsschutz: Module, die bisher eingeschaltet waren und zu keinem Paket gehören, bleiben als Einzelfreischaltung sichtbar.
- Einzelfreischaltungen setzt nur das AICONO Portal, mit Begründung; jede Änderung wird protokolliert. Bei Altverträgen ändert sie auch die Monatsrechnung – der Dialog weist darauf hin.

## v1.71.0 – 14.12.2026
- Benutzerverwaltung: Die neue Spalte „Zähler“ zeigt je Benutzer, wie viele Zähler freigegeben sind (mit den Namen beim Darüberfahren). Bei Tenant-Admins steht „Admin – sieht alle Zähler“.
- Über „Zähler-Freigaben verwalten“ (Zeilenmenü oder Klick auf das Badge) haken Sie die Zähler eines Benutzers nach Standort an – auch alle Zähler eines Standorts auf einmal – und speichern alles in einem Schritt. Wird eine Änderung abgelehnt, wird nichts gespeichert.
- Je Zähler ist sichtbar, worüber der Benutzer ihn sieht: „Alle Benutzer“, „Freigabe“ mit Zeitraum oder „Mieterstrom-Vertrag“ mit Ein- und Auszug. Abgelaufene Freigaben stehen ausgegraut mit Datum.
- Das Enddatum einer Freigabe heißt jetzt überall „Gültig bis einschließlich“.

## v1.70.0 – 14.12.2026
- Zähler-Sichtbarkeit je Benutzer: Tenant-Admins legen im Zähler unter „Bearbeiten“ → „Sichtbarkeit & Zugriff“ fest, ob alle Benutzer des Tenants oder nur ausgewählte Benutzer einen Zähler sehen.
- Freigaben haben „Gültig ab“ und „Gültig bis“. Ein Benutzer sieht nur Werte aus diesem Zeitraum – ein neuer Mieter also keine Werte des Vormieters. Leeres „Gültig bis“ heißt unbefristet.
- Die Einschränkung gilt überall: Zählerliste, Messwerte, Summen, Live-Werte, Alarme, Exporte, Kennzahlen, Copilot und automatische Berichte. Tenant-Admins sehen weiterhin alle Zähler ihres Tenants.
- Ein virtueller Zähler ist für einen Benutzer nur sichtbar, wenn er alle Quellen sehen darf. Mieterstrom-Nutzer sehen ihren Zähler nur innerhalb der Vertragslaufzeit.
- Jede Änderung der Sichtbarkeit und jeder Freigabe wird protokolliert.
- Behoben: Die Zählerübersicht konnte beim ersten Öffnen mit einer Fehlermeldung stehen bleiben.

## v1.69.2 – 11.12.2026
- Zusammenführen eines OCPP-Doppeleintrags mit einer Station: Die alten Rohmesswerte (Leistung, Strom, Spannung im Minutentakt) ziehen nicht mehr um und bleiben am archivierten alten Eintrag erhalten. Ladevorgänge, Zählerstände und Zuordnungen ziehen wie bisher um.
- Ein begonnener Umzug der Messwerte lässt sich beenden; der Abschlussbericht weist ihn aus.

## v1.69.1 – 11.12.2026
- Ladevorgänge aus Modbus: Eine falsch skalierte Ladeleistung aus dem Miniserver wird nicht mehr übernommen. Liegt sie über der Nennleistung der Station, wird sie verworfen und der Ladevorgang entsprechend gekennzeichnet.
- Fehlt der Energiezähler des Ladepunkts und ist die Leistung nur lückenhaft bekannt, ist die Energie als „unvollständig (Mindestwert)“ markiert.
- Bereits falsch gespeicherte Ladevorgänge sind als „ungültig“ gekennzeichnet, nicht gelöscht.
- Die Karte zum Messwert-Umzug zeigt, wie viele Anstöße abgebrochen wurden und wann zuletzt.

## v1.69.0 – 11.12.2026
- ELMI „Nur OCPP an AICONO“: Im Reiter „Energie“ fasst die Karte „Grenzen über OCPP“ alle Grenzen zu einem Profil für die ganze Station zusammen (Leistungsbegrenzung, statische Grenze, Lastmanagement, Abregelung nach § 14a). Es gilt immer der kleinste Wert.
- Neu dort: statische Grenze aus Absicherung minus Reserve, ohne Messgerät.
- Die Anbindung „Modbus + OCPP an AICONO“ ist wählbar, beim Anlegen und nachträglich im Reiter „Details“ unter „Anbindung der Station“.
- Ein Wechsel der Anbindung läuft in fester Reihenfolge und zeigt die Schritte vorher an. Schlägt ein Schritt fehl, bleibt die Anbindung, wie sie ist.
- Bei „Modbus + OCPP an AICONO“ zeigt der Reiter „OCPP“ Zustand und Ladeleistung beider Verbindungen nebeneinander und markiert Abweichungen.

## v1.68.0 – 11.12.2026
- Lastmanagement der Station wahlweise „Dynamisch“ oder „Statisch“: Statisch ist für Anschlüsse, an denen nur die Station hängt. Es gilt ein fester Höchstwert aus Absicherung minus Reserve, ein Zähler am Hausanschluss ist nicht nötig.
- Statisch regelt wahlweise nach Gesamtleistung oder nach L1/L2/L3 und prüft gegen die eigenen Messwerte der Station. Fehlen diese, bleibt der feste Höchstwert wirksam.
- Im statischen Betrieb sind Nullregelung, PV-Überschuss und PV-Konto nicht wählbar. Bestehende Stationen bleiben auf „Dynamisch“.

## v1.67.0 – 11.12.2026
- „Ladepunkt hinzufügen“ führt in drei Schritten durch Vorlage, Anbindung und Angaben. Neu wählbar ist die Vorlage „ELMI Power AiO 360“.
- Die Vorlage bestimmt, was die Seite des Ladepunkts zeigt. Stecker, Anschlüsse und Leistung kommen aus der Vorlage.
- Die Vorlage steht im Reiter „Details“. Korrigieren können sie nur Portal-Admins, mit Begründung und Protokolleintrag.

## v1.66.4 – 11.12.2026
- Sehr viele alte OCPP-Messwerte ziehen vor dem Zusammenführen in kleinen, geprüften Teilschritten zur Station um. Der Fortschritt steht im Reiter „OCPP“; nach einer Unterbrechung geht es an der offenen Stelle weiter.
- Solange der Umzug läuft, ist das Zusammenführen gesperrt. Der Abschlussbericht weist die vorab verschobenen Messwerte mit aus.

## v1.66.3 – 11.12.2026
- Abschlussbericht der Zusammenführung: Nach dem Verbinden eines alten OCPP-Eintrags mit einer Station steht im Reiter „OCPP“ ein Bericht als PDF und CSV bereit. Er zeigt den Bestand vorher und nachher, die übertragenen Datensätze und alle Prüfergebnisse.
- Besteht eine der Prüfungen nicht, wird die Zusammenführung vollständig zurückgenommen.

## v1.66.2 – 11.12.2026
- Modbus-Station mit einem alten OCPP-Eintrag verbinden: Im Reiter „OCPP“ zeigt „Mit bestehender Station verbinden“ zuerst eine Vorschau aller betroffenen Ladevorgänge, Messwerte und Zählerstände.
- Das Zusammenführen erfolgt erst nach Bestätigung durch Eingabe des Stationsnamens. Rechnungen und vorhandene Modbus-Ladevorgänge bleiben unverändert; der alte Eintrag wird archiviert, nicht gelöscht.
- Bei einem offenen Ladevorgang, offenen Befehl oder Zählerkonflikt wird ohne Änderung abgebrochen. Die OCPP-Anbindung bleibt zunächst unverändert; der Wechsel zu AICONO erfolgt separat.

## v1.66.1 – 11.12.2026
- Ladepunkt: Der Reiter „OCPP-Log“ heißt jetzt „OCPP“. Oben stehen die Verbindung (Adresse für die Wallbox, Ladepunkt-ID, Verschlüsselung, Anmeldung) und das Passwort, darunter alle OCPP-Daten der Wallbox mit Zeitpunkt und „veraltet“-Hinweis, zuletzt der Verlauf.
- OCPP-Passwort: wird nicht mehr angezeigt und nicht mehr lesbar gespeichert. „Neu erzeugen“ zeigt das neue Passwort genau einmal. Bestehende Wallboxen verbinden sich weiter mit ihrem bisherigen Passwort.
- Details → Bearbeiten: Ladepunkt-ID und Passwort stehen jetzt im Reiter „OCPP“.
- Ladevorgänge: Die Liste zeigt den Anschluss, bei Ladevorgängen aus Modbus auch die Spitzenleistung. Ladevorgänge aus Modbus sind eine Historie ohne Ladenutzer und erscheinen in keiner Rechnung.

## v1.66.0 – 11.12.2026
- Stationen mit Modbus-Regelung: Im Reiter „Details“ wählst du die Anbindung per OCPP: kein OCPP oder OCPP an ein fremdes Backend.
- Ladevorgänge aus Modbus: Ohne OCPP an AICONO bildet AICONO die Ladevorgänge selbst aus den Werten der Station (Beginn, Ende, Energie, Spitzenleistung, Ladestand des Autos). Sie dienen der Information, sind nicht eichrechtskonform und werden nie abgerechnet.
- Abregelung durch den Netzbetreiber (§ 14a): wirkt jetzt auch an Stationen mit Modbus-Regelung und begrenzt den Netzbezug der Station im Energiemanagement.

## v1.65.1 – 11.12.2026
- PV-Überschussladen: Früher gespeicherte Mindestleistungen unter 4.140 W wurden auf 4.140 W angehoben. Der Regler hat bereits mit diesem Wert gerechnet, das Ladeverhalten ändert sich nicht. Die Einstellungen lassen sich wieder normal speichern.

## v1.65.0 – 11.12.2026
- Laden: Je Anschluss wählst du den Lademodus: Sofortladen, PV-Überschuss (lädt nur mit Überschuss, pausiert darunter und startet von selbst wieder) oder Min + PV (lädt immer mit der Mindestleistung, bei Überschuss mit mehr).
- Laden: Je Ladepunkt stellst du die Nutzung auf privat oder öffentlich. Öffentliche Ladepunkte laden immer sofort; PV-Modi und Günstig-Laden sind dort gesperrt. Zugang, Tarife und Abrechnung ändert die Einstellung nicht.
- PV-Überschussladen: Die Leistung, mit der ein Auto gerade den Überschuss lädt, zählt zum Überschuss. Das Laden wird dadurch nicht mehr abwechselnd pausiert und gestartet. Begrenzt wird je Anschluss statt für die ganze Wallbox.
- PV-Überschussladen: Die Mindestleistung beträgt mindestens 4.140 W (6 A dreiphasig); der Wert in A steht daneben.
- Stationen mit eigener Regelung (ELMI) sind von den Lademodi ausgenommen und werden weiter nur vom Energiemanagement der Station geregelt.

## v1.64.0 – 10.12.2026
- ELMI: Neues PV-Konto je Station. AICONO zählt den PV-Strom mit, der in den Akku geladen wurde. Die neue Betriebsart „Nullregelung nur mit PV-Strom“ entlädt nur dieses Guthaben. Die bisherigen Betriebsarten arbeiten unverändert.
- ELMI: Du wählst, ob das Guthaben bis zum Verbrauch gilt oder nach einer einstellbaren Zeit abläuft, und ob Fahrzeugladung aus dem Akku abgezogen wird.
- ELMI: Akkukapazität und Wirkungsgrad (Hin und Rück) trägst du in der Einrichtung der Station ein. Mit Kapazität ist das Guthaben nie größer als der Strom im Akku.
- ELMI: Ein Diagramm zeigt eingezahlt, entnommen und verfallen für Tag, Woche, Monat und Jahr. Der Regelverlauf zeigt das PV-Guthaben je Lauf.
- ELMI-Stationen stehen in Stromhandel und Lastspitzenkappung nicht mehr zur Auswahl; sie werden nur vom Energiemanagement der Station geregelt.

## v1.63.0 – 10.12.2026
- ELMI: Die Grenze am Hausanschluss lässt sich wahlweise je Phase (L1/L2/L3) überwachen. Die am stärksten belastete Phase bestimmt, wie viel Netzleistung die Station bekommt. Dafür ordnest du die Wirkleistung je Phase zu; Strom und Spannung sind optional.
- ELMI: Die Phasenrechnung begrenzt nur zusätzlich. Fehlen Phasenwerte oder passen sie nicht zur Gesamtleistung, rechnet der Regler wie bisher und zeigt das im Regelverlauf.
- ELMI: Der Regelverlauf zeigt die Werte je Phase und nennt die begrenzende Phase, auch im CSV-Export.

## v1.62.1 – 10.12.2026
- ELMI: „Heartbeat gesendet“ und „Rückmeldung ELMI 1052“ getrennt sichtbar. Offline-Warnung erst nach fünf Minuten ohne passende Rückmeldung. Die Regelung läuft bei verzögert abgefragter Rückmeldung weiter.

## v1.62.0 – 10.12.2026
- ELMI: Außerhalb der Zeitfenster ruht eine Station mit Speicher immer; das Feld „Grundeinstellung“ entfällt dort. Bestehende Einstellungen wurden in Zeitfenster umgewandelt, das Verhalten bleibt gleich.
- ELMI: Neue Wochenübersicht mit sieben Tagen. Zeiten ohne Zeitfenster sind schraffiert; ein Klick auf einen Tag zeigt ihn in der Tagesübersicht.
- ELMI: Die Mindestleistung der Station ist je Station einstellbar, ab 2 kW. Unter 5 kW bestätigst du beim Speichern, dass in der ELMI derselbe Wert eingestellt ist.
- ELMI: Der Regelverlauf zeigt, ob die Station auf den Sollwert reagiert hat, und ordnet die Rückmeldung des Sollwerts dem richtigen Eintrag zu. Die Spalte heißt jetzt „Rückmeldung Sollwert (1078)“.
- ELMI: Die Nullregelung rechnet beim Entladen mit der gemessenen Stationsleistung.

## v1.61.1 – 10.12.2026
- Live-Werte laden schneller: Der letzte Zählerstand je Zähler erscheint auch bei Zählern mit langer Historie sofort; Zeitüberschreitungen entfallen.

## v1.61.0 – 09.12.2026
- ELMI: Ein gemeinsamer Wochenplan ersetzt die getrennten Zeitfenster. Je Zeitfenster wählst du Uhrzeit, Wochentage und die Betriebsart: Batterie laden, Nullregelung, PV-Überschuss oder Ruhe. PV-Überschuss und Batterieladen lassen sich damit kombinieren.
- ELMI: PV-Überschussladen hat einen Mindest-Überschuss für den Start (ab 5 kW) und läuft bei kurzen Einbrüchen bis zu 2,5 Minuten weiter.
- ELMI: Der Regelverlauf zeigt, ob die Stationsleistung gemessen oder aus dem letzten Sollwert übernommen wurde.

## v1.60.0 – 09.12.2026
- ELMI: Die Nullregelung hat einen eigenen Ein/Aus-Schalter. Ausgeschaltet laufen Ladeplan, PV-Überschussladen und Fahrzeugvorrang weiter.

## v1.59.0 – 09.12.2026
- ELMI: Die Nullregelung lässt sich direkt im Bereich „Energiemanagement Speicher“ über „Automatik / Manuell“ ein- und ausschalten; je nach Betriebsart erscheinen nur die passenden Einstellungen.

## v1.58.1 – 09.12.2026
- Der Mindest-Ladestand der Batterie lässt sich nur noch von 10 % bis 100 % einstellen.

## v1.58.0 – 09.12.2026
- ELMI-Stationen über Modbus: Die Seite „Energiemanagement“ führt jetzt Schritt für Schritt von oben nach unten – Datenquelle, Miniserver, Sensoren, Leistungsbegrenzung, Speicher ja/nein, PV-Überschussladen, Vorrang, Regelung, Energiemanagement Speicher, Register und Regelverlauf.
- Station ohne Speicher: Mit dem Schalter „Station hat einen Batteriespeicher“ verschwinden alle Bereiche, die den Akku steuern oder abfragen. Meldet die Station einen Ladestand, lässt sich „ohne Speicher“ zum Schutz des Akkus nicht speichern.
- Ein Knopf „Alles speichern“ für die ganze Seite: Es wird entweder alles gespeichert oder nichts.
- Änderungen an Sicherungen, Zähler am Hausanschluss und Speicher-Schalter stehen im Audit-Protokoll.
- Die Regelung selbst ist unverändert.

## v1.57.1 – 09.12.2026
- Die lange ELMI-Registertabelle ist jetzt deutlich kompakter: Jede Obergruppe lässt sich über ihre Überschrift auf- und zuklappen. Beim Öffnen sind alle Gruppen eingeklappt; Zuordnungen und aktuelle Werte bleiben unverändert.

## v1.57.0 – 09.12.2026
- Neu für ELMI-Stationen über Modbus: Karte „Energiemanagement Speicher und Station“. Leistungsbegrenzung, Ladeplan, PV-Überschussladen und Vorrang arbeiten mit der Nullregelung in einem Regler zusammen.
- Leistungsbegrenzung: Hausanschluss-Sicherung und Stations-Obergrenze in Ampere sowie ein Sicherheitsabstand. Kein Wert für die Station liegt über der kleinsten Grenze.
- Ladeplan: Akku laden von Uhrzeit bis Uhrzeit, auch je Wochentag, mit fester oder maximal verfügbarer Leistung bis zum Ziel-Ladestand. PV-Überschussladen lädt nur mit Überschuss. Beides zusammen ist gesperrt.
- Vorrang „Speicher“ oder „Fahrzeug“: Bei Fahrzeugvorrang lädt der Akku das Auto, das Netz kommt mit der maximal verfügbaren Leistung dazu.
- Stationen ohne Batteriespeicher lassen sich einstellen; dort gelten Leistungsbegrenzung und PV-Überschussladen für das Fahrzeug.
- Die bisherigen vier Energiefunktionen für OCPP-Ladestationen erscheinen bei diesen Stationen nicht mehr. OCPP-Ladestationen bleiben unverändert.
- Hinweis: AICONO reagiert im Minutentakt. Ein Schutz je Phase im Miniserver bleibt empfohlen.

## v1.56.0 – 09.12.2026
- Neu: „Regelverlauf“ beim ELMI-Speicher. Jeder Regellauf, Moduswechsel und Handbefehl wird mit Referenzwert, Sollwert, gesendetem Wert, Ist-Leistung, Ladestand und Rückmeldung der Station festgehalten. Zeitraum wählbar, CSV-Export, Aufbewahrung 90 Tage.
- Der Ladestand der ELMI kommt jetzt ausschließlich aus Register 1004. Fehlt er oder ist er älter als 15 Minuten, pausiert die Automatik („Pausiert (SOC unbekannt)“).
- Akkuschutz in Automatik und Handbetrieb: kein Entladen am Mindest-Ladestand oder bei unbekanntem SOC, kein Laden ab 100 %. Zeigt der Referenzzähler Netzbezug, während der Speicher lädt, wird das Laden beendet.

## v1.55.0 – 09.12.2026
- ELMI übernimmt maximale Lade- und Entladeleistung automatisch aus Register 1074/1076; die manuellen Eingabefelder entfallen. Die aktuellen Grenzen bleiben in der Statusanzeige sichtbar.
- Anschlussleistungen A/B werden direkt in kW gelesen; die Einheitenwahl entfällt. Sollwerte werden mit dem festen Faktor 10.000 gesendet, ohne zusätzliches Eingabefeld.
- Optionale Fahrzeug- und Heartbeat-Zuordnungen sind ausgeblendet; die Registertabelle liefert ihre Werte weiterhin automatisch. Ohne aktuelle gültige Leistungsgrenze wird in der betreffenden Richtung nicht geladen beziehungsweise entladen.

## v1.54.1 – 09.12.2026
- Die Regelung nutzt für Loxone-Referenzzähler zuerst den aktuellen Miniserver-Wert statt des 5-Minuten-Verlaufs. Historische Ersatzwerte werden bis zwölf Minuten berücksichtigt, um Lücken durch verzögertes Speichern zu vermeiden.
- Der 3-Minuten-Regelzyklus bleibt unverändert. Ohne gültigen Messwert gilt weiterhin der Schutz-Sollwert 0 kW; ein alter Sollwert wird nicht gehalten.

## v1.54.0 – 09.12.2026
- Status und Live-Ladeleistung in kW je Anschluss in Übersicht und Details; vorhandene OCPP-Phasenströme werden angezeigt. Netzleistung bleibt separat. Fehlende oder unklare Werte werden nicht erfunden.
- Kurzzeitig abgebrochene Heartbeat-Übertragungen werden nach 500 ms erneut versucht; Warnung erst nach zwei fehlgeschlagenen Takten, verständliche Meldung statt Netzwerkdetails. Online-Prüfung und Speichersteuerung unverändert.
- Für ELMI werden vorhandene A/B-Registerzuordnungen genutzt; keine doppelte Pflege. Die Ausgangseinheit W/kW lässt sich über der Registertabelle speichern; bei Leons ELMI ist das bestätigte kW bereits hinterlegt.

## v1.53.0 – 09.12.2026
- „Ladepunkt hinzufügen“ fragt zuerst die Verbindungsart ab: OCPP oder Modbus. Der separate Knopf „Modbus-Wallbox“ entfällt.
- Modbus-Ladepunkte zeigen keine OCPP-Reiter (OCPP-Log, Wartung, Eichrecht, Zugangssteuerung) und keine OCPP-ID/Passwort mehr. OCPP-Ladepunkte bleiben unverändert.
- Statistik und Warnungen von Modbus-Ladepunkten richten sich nach dem Heartbeat. Die Statistik beginnt mit dieser Version; rückwirkende Werte gibt es nicht.
- Zählerstand: Bezug und Lieferung werden getrennt angezeigt.
- ELMI-Registertabelle: Register 1002, 1048, 1050, 1054, 1056, 1064, 1080, 1082 und 1202 samt Zuordnungen entfernt.

## v1.52.1 – 09.12.2026
- ELMI-Speicher: Umschalten auf „Automatik“ repariert. Eine alte Schutzregel setzte die Nullregelung wieder auf „Manuell“ zurück. Die Sperre für Entladung ins öffentliche Netz bleibt unverändert.

## v1.52.0 – 08.12.2026
- ELMI AiO 360: Was in der Registertabelle zugeordnet ist, gilt automatisch auch für die Ladestation (Heartbeat-Rückmeldung, Status und Ladeleistung der Ladepunkte A/B). Die Felder unter „Live-Werte aus Loxone“ müssen nicht mehr doppelt ausgefüllt werden.
- Online-Anzeige nach Heartbeat-Rückmeldung: Beim Zählerwert ist die Station bei Rückmeldung 0 sofort offline, beim Impuls (1/0) erst nach 60 Sekunden ohne 1.

## v1.51.1 – 08.12.2026
- ELMI AiO 360: Wird der Heartbeat ausgeschaltet, geht der Eingang im Miniserver sofort auf 0 und behält nicht mehr seinen letzten Wert.

## v1.51.0 – 08.12.2026
- ELMI AiO 360: Der Speicher hat jetzt die Betriebsarten „Automatik“ und „Manuell“. Ein von Hand gesendeter Sollwert bleibt stehen; „Automatik“ ersetzt ihn sofort durch den berechneten Wert der Nullregelung.
- Heartbeat: Der Impuls wird nach 2 s wieder auf 0 gesetzt. Für die ELMI ist „Zählerwert alle 10 s“ die empfohlene Einstellung.
- Die Registertabelle enthält alle Register aus der ELMI-Anleitung v1.4, auch die Werte der Ladepunkte A und B.

## v1.50.0 – 08.12.2026
- Ladestationen über Loxone: „Lädt“ erscheint nur noch, wenn wirklich ein Fahrzeug lädt (Fahrzeug-/Ladestatus oder Leistung ins Fahrzeug).
- Stationen mit eigenem Speicher (z. B. ELMI AiO 360): Der Zählerwert wird als Netzleistung der Station angezeigt, nicht mehr als Ladeleistung. Standby und Speicherladung gelten nicht als Laden.
- „Online“ kann an die Heartbeat-Rückmeldung der Station gebunden werden.

## v1.49.0 – 08.12.2026
- ELMI AiO 360: Sollwerte werden weiterhin in kW eingegeben. AICONO rechnet sie vor dem Senden an den Miniserver selbst um (Einstellung „Umrechnung Sollwert“, ELMI: 10 kW → 100000).
- Heartbeat: AICONO sendet den Lebenspuls jetzt alle 10 s selbst – wahlweise als Impuls, als Zählerwert oder wie bisher nur als Freigabe.
- Behoben: Texteingänge und der Heartbeat-Eingang im Miniserver erhalten nicht mehr den Wert „all“.

## v1.48.0 – 08.12.2026
- Ladestationen: Eine Modbus-Wallbox kann jetzt auch ohne AICONO Gateway angelegt werden, wenn sie vor Ort an einem Loxone Miniserver hängt. Dazu unter „Modbus-Wallbox“ die Anbindung „Loxone Miniserver“ wählen.
- Ladeleistung (kW), Zählerstand (kWh) und der Zustand „Lädt“/„Verfügbar“ kommen dann aus den Sensoren des Miniservers – auch ohne OCPP-Verbindung. Sichtbar in der Ladepunkt-Liste und in der Detailansicht.
- Bei bestehenden Stationen lässt sich die Datenquelle im Reiter „Energiemanagement“ umstellen.
- Hinweis: Die Werte gelten für die gesamte Station. Ladevorgänge und Abrechnung werden weiterhin nur über OCPP erfasst.

## v1.47.0 – 08.12.2026
- Modbus-Wallbox: AC-/DC-System sowie 1, 2 oder mehr Ladeanschlüsse beim Anlegen auswählen. Die Anschlüsse werden mit der neuen Station verknüpft.
- Host-IP klar beschrieben: bei direktem Modbus die IP der Ladestation; Loxone nutzt die separate Miniserver-Anbindung.
- Getrennte Live-Messwerte je Anschluss benötigen weiterhin passende Register und Gateway-Unterstützung.

## v1.46.0 – 08.12.2026
- ELMI AiO 360: Nullregelung des integrierten Speichers direkt im Ladepunkt unter „Energiemanagement“. Der Speicher lädt bei Einspeisung und entlädt bei Netzbezug, damit der Hausanschluss bei etwa 0 kW liegt.
- Einstellbar: Gesamt-Hauszähler als Referenz, maximale Lade-/Entladeleistung, Sicherheitspuffer, Mindest-Ladestand und Zeitraum (ganztägig oder Zeitfenster, z. B. 22–08 Uhr).
- Heartbeat (Register 1204) ein- und ausschaltbar; Tabelle der Modbus-Register mit aktuellen Werten und Sollwert von Hand für Tenant-Admins. Entladen ins öffentliche Netz bleibt gesperrt.
- Voraussetzung: Die Station ist per Modbus am Loxone Miniserver angebunden und der Miniserver ist für AICONO erreichbar.

## v1.45.6 – 07.12.2026
- Ladestationen: Das Ende eines Ladevorgangs wird der Station immer bestätigt. Das behebt Dauerwiederholungen alter Meldungen und häufige Verbindungsabbrüche (u. a. MENNEKES Amedio). Wirksam nach Aktualisierung des Ladeservers.

## v1.45.5 – 27.11.2026
- Sicherheitsupdate: Paketzuordnungen, Ladepunkt-Firmware, Wallbox-Vorlagen und Gateway-Versionskanäle sind nur noch für berechtigte Rollen lesbar; Konten der Mieter-App haben darauf keinen Zugriff mehr.

## v1.45.4 – 24.11.2026
- Wiederherstellung der fehlenden Funktion „Fehlbuchung zurücknehmen“ beim Live-Update abgesichert; Parameter und Zugriffsrechte werden vor Freigabe geprüft.
- Ausgestellte Rechnungen zuerst stornieren. Historische Belege und Tenant-Daten bleiben erhalten; nur offene Entwürfe werden angepasst.

## v1.45.3 – 16.11.2026
- Sicherheitsupdate: strengere Zugriffsprüfungen zwischen Tenants, geschützte E-Mails, Berichte und Exporte. Modulpreise sehen nur noch Portal- und Partner-Berechtigte.

## v1.45.2 – 16.11.2026
- Loxone Miniserver können über eine direkte Adresse / DynDNS mit Portweiterleitung angebunden werden, da Loxone Remote Connect keinen Fremdzugriff mehr erlaubt.

## v1.45.1 – 12.11.2026
- Live-Deploy erkennt und ergänzt fehlende Ladepunkt-Felder und ELMI-/Gemini-Vorlagen trotz früherer Erledigt-Markierung.
- Aktuelle Vestel-Register werden geprüft; bei verbleibenden Fehlern wird die neue Version nicht aktiviert. Bestehende Stationen und Tenant-Daten bleiben erhalten.

## v1.45.0 – 12.11.2026
- Feste Paketlaufzeiten zählen bei Voraussetzungen und schützen vor erneuten Doppelbuchungen.
- Einmalbuchungen erlauben einen vereinbarten Gesamtpreis direkt, beispielsweise 6.000,00 € für 60 Monate; EK bleibt unverändert.
- Fehlbuchungen können nach Stornierung ausgestellter Rechnungen zurückgenommen werden; historische Belege bleiben erhalten.

## v1.44.2 – 12.11.2026
- Einmalbuchungen in Einrichtung werden bei Übergabe abgerechnet; bestehende Kündigungen bleiben bei Laufzeitpflege erhalten.
- Rechnungs-Bankdaten bleiben bei leeren Partner-Stammdaten erhalten. Fehler beim Eichrecht-Abschluss und bei langen Tagesanalysen korrigiert.
- Zugriffsschutz für technische Daten und Sicherungen sowie Prüfung beim Live-Deploy verstärkt.

## v1.44.1 – 11.11.2026
- Supportkontakt: info@aicono.org; Telefon-Support wird nicht mehr angezeigt.

## v1.44.0 – 11.11.2026
- „Neue Rechnung“ bietet Rabatte in Prozent oder Euro, Rabattzeitraum, Laufzeit, Zahlungsweise und Abrechnungsintervall mit berechneter Vorschau.
- Es entsteht nur eine Rechnung, kein Vertrag und keine Paketfreischaltung. Einmalzahlung fasst Monatspreise über die Laufzeit zusammen; 100 % Rabatt erzeugt einen 0-€-Hinweis statt einer buchbaren Rechnung.

## v1.43.1 – 10.11.2026
- Einladungs- und Passwort-Links führen auf dem Live-System wieder zur Live-Anmeldung.

## v1.43.0 – 07.11.2026
- Zahlweise „Einmalig“ berechnet Laufzeit × Monatspreis in einer Rechnung.
- Quartalsweise wird immer zu Quartalsbeginn im Voraus abgerechnet.

## v1.42.0 – 07.11.2026
- Tenants ohne gebuchte Pakete sehen nur noch Dashboard und Einstellungen.

## v1.41.0 – 06.11.2026
- Der Tenant-Admin erhält seine Zugangsmail erst, wenn auf „Übergeben“ geklickt wird.

## v1.40.0 – 06.11.2026
- Pakete für Tenants in Einrichtung schalten sofort frei; Abrechnung und Einrichtungsgebühr beginnen erst am Tag der Übergabe.

## v1.39.2 – 04.11.2026
- Im Menü erscheinen nur noch gebuchte Bereiche; sichtbare Menüpunkte lassen sich immer öffnen.
- Keine leeren Seiten mehr, wenn die Paketfreischaltung kurz nicht geladen werden kann.

## v1.39.1
- Gelöschte Zähler verschwinden sofort; schlägt das Löschen fehl, erscheint eine Meldung.
- Vestel AC: Ladestationsvorlage nach neuer Herstellerspezifikation aktualisiert.

## v1.39.0 – 03.11.2026
- PV-Überschussladen sichtbar: Live-Energiefluss, Regelentscheidungen Schritt für Schritt, Tagesanalyse und Prüfliste in der Ladegruppe und als Dashboard-Widget.
- Funktioniert auch ohne Speicher; ELMI-Speicher darf beim Laden immer entladen. Regelung alle 3 Minuten.

## v1.38.4 – 03.11.2026
- Ladevorgänge erscheinen jetzt noch am selben Tag in der Energieanalyse.

## v1.38.3 – 03.11.2026
- Partnerliste zeigt das Abrechnungsmodell verständlich als „Wiederverkauf“ oder „Provision“.

## v1.38.2 – 03.11.2026
- Partner-Rechnungen berücksichtigen Logo und Farben aus den Partner-Einstellungen, auch in der Vorschau.
- Das Design wird bei Freigabe gespeichert; spätere Änderungen lassen ausgestellte Rechnungen unverändert.

## v1.38.1 – 03.11.2026
- Neue Tenants starten in beiden Portalen ausdrücklich „In Einrichtung“; ohne Sitzungsprotokoll kein Fernzugriff.
- Live-Deploy prüft auch die heutigen Paketänderungen und ausgelieferten Funktionen vor der Freigabe.
- Bei Deploy-Fehlern bleibt die Datenbank erhalten; übergebene Tenants und Kundenfreigaben bleiben unverändert.

## v1.38.0 – 03.11.2026
- Pakete korrigieren; Entwürfe neu berechnen, ausgestellte Rechnungen schützen.
- Jährliche Abrechnung und je Paket individuelle Prozent-/Euro-Rabatte mit Zeitraum und Ablaufwahl.
- Partner-Rabattanfragen direkt erreichbar; Daten bleiben bei Paketende erhalten.
- Fehlbuchungen vor Rechnungsausstellung sofort zurücknehmen; Pakete danach erneut buchbar. Lokale Gateway-Ablaufprüfung benötigt separates Gateway-Update.


## v1.37.2 – 03.11.2026
- Live-Deploy prüft Einrichtung, Übergabe und Ladestationsvorlagen vor der Freigabe.
- Teilweise installierte Einrichtungsfunktionen werden vervollständigt; übergebene Tenants bleiben unverändert.
- Partner-Tenant-Liste bleibt bei zusätzlichen Spalten kompatibel; Ladefehler sind sichtbar und erneut ladbar.

## v1.37.1 – 03.11.2026
- Vestel AC Gemini Dual: Lastmanagement über Modbus mit jedem Zähler am Standort, inkl. sicherem Rückfallstrom bei Verbindungsausfall.

## v1.37.0 – 03.11.2026
- „Ladepunkt hinzufügen“ startet mit einer Vorlage; festgelegte Werte wie Steckertyp, Leistung und Kabel sind nicht mehr falsch einstellbar.
- Neue Vorlage Vestel AC Gemini Dual; ELMI All-in-One nur noch mit CCS.
- Bei fest angeschlagenem Kabel wird „Kabel entriegeln“ nicht mehr angeboten.

## v1.36.0 – 03.11.2026
- Neue Tenants können vor der Übergabe an den Kunden vollständig eingerichtet werden („Einrichtung öffnen“), ohne dass Remote-Support freigegeben sein muss.
- Mit „Einrichtung abschließen & übergeben“ oder der ersten Anmeldung des Tenant-Admins endet die Einrichtung dauerhaft; Einrichtungssitzungen werden nicht als Support-Zeit berechnet.

## v1.35.1 – 02.11.2026
- Für Partner freigeschaltete Pakete erscheinen ohne Neuladen in der Paketauswahl ihrer Tenants.
- Auch im AICONO Portal berücksichtigt die Auswahl die Freigaben des Partners des gewählten Tenants; Paketvoraussetzungen bleiben erhalten.

## v1.35.0 – 02.11.2026
- Rabatt in Prozent wahlweise dauerhaft oder für einen Zeitraum bei der Paketbuchung vergeben. Nach Ablauf gilt automatisch der VK ohne Rabatt; der Partner-EK bleibt gleich.
- Vorschau und Rechnungen berücksichtigen den Zeitraum im Halbmonatsraster.
- Ladeinfrastruktur zeigt Preise und Buchungsregeln übersichtlich statt als langen Fließtext.

## v1.34.0 – 02.11.2026
- Ladepunkte und weitere Liegenschaften mit gewünschter Menge buchen; Preise und Rabatt werden berücksichtigt.
- Gebuchte Mengen sind feste Obergrenzen; zusätzliche Kapazität ist nachbuchbar. Basis enthält eine Liegenschaft, Enterprise unbegrenzte Liegenschaften.
- Mengen stehen auf dem gemeinsamen Rechnungsentwurf, ohne doppelte Nutzungsabrechnung; bisherige Tenants bleiben unverändert.

## v1.33.0 – 02.11.2026
- Gleichzeitig gebuchte Pakete und Zusatzleistungen je Tenant stehen auf einer gemeinsamen Rechnung, mit Leistungszeitraum je Position.
- In der Partner-Abrechnung öffnet das Augen-Symbol die PDF-Vorschau direkt im EMS, ohne Freigabe oder Versand.
- Bereits ausgestellte Rechnungen bleiben unverändert.

## v1.32.0 – 02.11.2026
- Startdatum bei Paketbuchungen frei im Kalender wählbar, mit aktualisierter Preisvorschau im Halbmonatsraster.
- Rabatt in Prozent je Position eingeben: Endkunden-VK und Marge berechnen sich automatisch. Auch manuelle Preisänderungen aktualisieren den Rabatt; der EK bleibt unverändert.

## v1.31.0 – 02.11.2026
- Beim Paket buchen werden die nutzungsabhängigen Preise angezeigt, z. B. 8,00 € je Ladepunkt und Monat.
- Die Partner-Stammdaten erscheinen automatisch als Absender auf neuen Rechnungen des Partners an seine Tenants.
- Partner-Portal: neuer Menüpunkt „Partner-Einstellungen“ mit Stammdaten (Firma, Anschrift, Steuernummer, USt-IdNr., Handelsregister, Bankverbindung) und Branding.

## v1.30.0 – 02.11.2026
- Mehrere Pakete gleichzeitig buchbar, mit klarer Preisübersicht (VK, Rabatt, Endkundenpreis, EK, Marge).
- Partner können Endkunden einen Rabatt in Prozent auf den VK geben.
- Abrechnung im Halbmonatsraster statt taggenau.
- Keine Unterscheidung mehr zwischen Kommune und Industrie.

## v1.29.0 – 02.11.2026
- Unter der Paketauswahl sind eigene Rechnungsposten mit Bezeichnung, Menge und Nettopreis möglich – einmalig oder regelmäßig monatlich, quartalsweise oder halbjährlich. Rechnungen entstehen als Entwürfe zur Prüfung; bestehende Paketverträge bleiben unverändert.
- „Neue Rechnung“ kombiniert auf Wunsch Pakete und eigene Posten in einem einzelnen Entwurf.

## v1.28.1
- Beim Anlegen eines Tenants im AICONO Portal kann jetzt die Art gewählt werden: Kommune, Gewerbe/Industrie, Privat oder Sonstige.

## v1.28.0 – 31.10.2026
- Einheitliche Bezeichnung: überall „Tenant“ statt „Mandant“ oder „Kunde“; die Rolle heißt jetzt „Tenant-Admin“.

## v1.27.4 – 31.10.2026
- Paketverkauf erzeugt sofort Rechnungsentwürfe für AICONO und Partner; einmalige und automatische Folgerechnungen sind geprüft. Der Buchungsbutton heißt „Buchen & Rechnung erstellen“. Prüfung, Freigabe und Versand bleiben manuell.

## v1.27.2 – 31.10.2026
- AICONO Portal: Mandantenübersicht zeigt den zugehörigen Partner.

## v1.27.0 – 31.10.2026
- Abrechnung im AICONO Portal und im Partnerportal klarer gegliedert: Rechnungen, Verträge und Rabatte in eigenen Reitern; Rechnungen an Partner und an Direktkunden getrennt filterbar.

## v1.26.2 – 31.10.2026
- Partnerportal: Abrechnungsseite übersichtlicher mit drei Reitern – Übersicht, Verkäufe & Rechnungen, Preise & Margen.

## v1.26.1 – 31.10.2026
- Partnerportal Branding: Farbauswahl funktioniert wieder, mit Vorschau und Formatprüfung.

## v1.26.0 – 31.10.2026
- Vertragslaufzeit je Paketvertrag in Monaten wählbar, mit automatischer Verlängerung oder automatischem Ende; später änderbar durch AICONO und Partner.

## v1.25.1 – 31.10.2026
- Partnerportal: „Rabatt bei AICONO anfragen“ ist unter Abrechnung eingeklappt und öffnet per Klick.

## v1.25.0 – 31.10.2026
- Partner verkaufen Pakete jetzt an genau einer Stelle: beim Endkunden im Reiter „Pakete & Verkauf“.
- AICONO sieht je Kunde, was der Partner verkauft hat und wie viele Ladepunkte neu dazugekommen sind.

## v1.23.0 – 31.10.2026
- Portal: Pakete werden Partnern jetzt als ganze Pakete freigeschaltet. Partner können ihren Kunden nur freigeschaltete Pakete verkaufen.

## v1.22.0 – 31.10.2026
- Portal: Kundenseite zeigt statt „Module“ und „Lizenz“ jetzt den Reiter „Pakete“; Zahlungsart und SEPA stehen unter „Abrechnung“.

## v1.21.5 – 30.10.2026
- Portal: „Module & Bundles“ heißt jetzt „Modulpreise (Altverträge)“.

## v1.21.4 – 30.10.2026
- Portal: Der Menüpunkt „Lizenzen“ entfällt – Verträge werden über Pakete gebucht.

## v1.21.3 – 30.10.2026
- Partnerportal: Ladeinfrastruktur hat beim Tenant wieder eine eigene Karte zum Freischalten; abgerechnet wird je Ladepunkt.

## v1.21.2 – 30.10.2026
- Partnerportal: Unter „Module & Lizenzen“ stehen jetzt die Pakete im Vordergrund; alte Einzelmodule erscheinen nur noch bei Altverträgen in einem einklappbaren Bereich.

## v1.21.0 – 30.10.2026
- Einstellungen → „Paket & Rechnungen“ für Kunden-Admins: gebuchte Pakete mit enthaltenen Funktionen (ohne Preise), nicht freigeschaltete Funktionen mit Hinweis „Im Paket X enthalten – Anfrage an Partner/AICONO“ und alle ausgestellten Rechnungen an den Kunden (von AICONO oder vom Partner) als PDF mit E-Rechnung. Normale Benutzer sehen den Bereich nicht.
- Abnahmetests der Paketabrechnung (Fälle A, B, C, Flatrate, Neukunde, anteilig, Mengenänderung, Support-Prüfung, Paket 6) als automatische Tests hinterlegt.

## v1.20.0 – 30.10.2026
- Partner-Portal → Abrechnung: Die Preisliste zeigt jetzt Pakete und Mengenpreise mit Einkauf (EK), empfohlenem Verkaufspreis (UVP), eigenem Verkaufspreis und Marge, getrennt für Kommunen und Industrie. Die alte Modulpreisliste erscheint nur noch für Kunden mit Altvertrag.
- „Rabatt bei AICONO anfragen“: Auswahl von Paketen, Mengenpreisen und Remote-Support-Flatrate statt Einzelmodulen. Freigegebene Rabatte mindern den EK der gewählten Positionen.
- Margen je Tenant werden für Paketkunden aus der Monatsübersicht berechnet (inkl. Rabatte, eigene Verkaufspreise je Segment).
- Provisions-Partner sehen die erwartete Provision je Tenant und ihre Provisionsgutschriften.
- Übersicht: Die Kachel „Offene Abrechnung“ zeigt die Summe der offenen AICONO-Einkaufsrechnungen.

## v1.19.0 – 30.10.2026
- Rechnungsflüsse nach Partnermodell: Direktkunden zur UVP; Wiederverkaufs-Partner erhalten eine Sammelrechnung je Monat zum EK, gegliedert nach Kunde (inkl. Einrichtung im Aktivierungsmonat); Provisions-Partner erhalten eine monatliche Provisionsgutschrift, der Kunde wird zur UVP abgerechnet.
- Partner erhalten je Kunde automatisch einen Endkunden-Entwurf mit eigenen Preisen und können eigene Positionen ergänzen; AICONO sieht diese Rechnungen nicht.
- Warnung beim Generieren, wenn ein offener Direktentwurf an einen Kunden eines Wiederverkaufs-Partners besteht; Eigenbedarf des Partners wird „An Partner“ gekennzeichnet.
- Korrektur freigegebener Rechnungen nur noch per Storno-Rechnung mit Bezug auf das Original (AICONO und Partner).
- Alle Rechnungs-PDFs enthalten eine E-Rechnung (ZUGFeRD, EN 16931); Leitweg-ID je Kunde für Behörden.
- Lexware: Rechnungen werden weiter als Entwurf übertragen und dort abgeschlossen; die Liste zeigt ehrlich „In Lexware (Entwurf)“.

## v1.18.0 – 30.10.2026
- Monatsübersicht nach Paketen berechnet für umgestellte Kunden UVP und EK je Position und ist dort Grundlage der Monatsrechnung („Positionen“ aufklappbar).
- Mengen werden automatisch gezählt (täglicher Zähllauf): Ladepunkte mit mindestens einem aktiven Tag, Liegenschaften, abgerechnete Ladevorgänge, Pakete taggenau anteilig, Remote-Support, Support je 15 Min., Einrichtung im Aktivierungsmonat.
- Support-Sitzungen über 4 Stunden oder ohne Ende werden nicht automatisch berechnet, sondern als „Prüfen“ markiert.
- Freigegebene Partnerrabatte mindern den EK; Summen je Partner und für Direktkunden.
- Neue Spalte „Änderung zum Vormonat“; Mengenänderungen über 50 % markieren den Entwurf gelb. Nachträgliche Mengen werden im nächsten Lauf nachberechnet.
- Partner sehen Mengenänderungen ihrer Kunden einmal täglich gesammelt unter Abrechnung.
- Neue Kunden werden ab Anlage nach Paketen abgerechnet; Bestandskunden bleiben unverändert.

## v1.17.0 – 30.10.2026
- „Paket buchen“ belegt den Preis automatisch aus der Preisliste vor (Direktkunde UVP, Partnerkunde EK); abweichende Preise nur mit Begründung, gekennzeichnet als „individueller Preis“.
- Neu buchbar: „Einrichtung (einmalig)“. Ladepunkte und weitere Liegenschaften werden nicht mehr manuell gebucht, sondern automatisch gezählt.
- Voraussetzungen werden geprüft (Pakete 2/3/5 nur mit Paket 1, Paket 6 nur mit weiterem Paket oder Ladepunkten); ab 7 Liegenschaften Hinweis auf Paket 6.
- Kündigen eines Pakets schaltet nur Module ab, die kein anderes Paket abdeckt und die nicht einzeln freigeschaltet sind.
- Neuer Schalter „Abrechnung nach Paketen“ je Kunde mit Paketvorschlag; gilt ab dem Folgemonat, Modulpreise werden danach nur angezeigt.

## v1.16.3 – 30.10.2026
- Preisstammdaten aktualisiert: Ladepunkt 8 € / Partner 6 € pro Monat, Remote-Support-Flatrate 149 € / Partner 112 € – jetzt auch für Partner buchbar.
- Preisänderungen werden mit Gültig-ab-Datum versioniert und automatisch protokolliert; bereits erzeugte Rechnungen bleiben unverändert.
- Die bisherigen Bundles sind als „Altvertrag – nicht mehr buchbar“ gekennzeichnet; Kunden mit bestehender Buchung werden unverändert weiter abgerechnet.

## v1.16.2 – 30.10.2026
- Fernstart eines Ladevorgangs ist jetzt auch möglich, wenn das Fahrzeug bereits angesteckt ist (Status „Vorbereitung“).
- Im OCPP-Protokoll werden reine Hersteller-Statusmeldungen (z. B. ELMI 0x0B0B0000) nicht mehr als Fehler markiert.

## v1.16.1 – 30.10.2026
- Alle OCPP-Ladestatus getrennt dargestellt, insbesondere Vorbereitung, Fahrzeug-/Stationspause, Beendet und Reserviert. Offene Sitzungen überschreiben gemeldete Zustände nicht; Statusanzeige in Listen, Details, Karten, Widgets und Lade-App vereinheitlicht.

## v1.16.0 – 30.10.2026
- Neue Buchungen und Rechnungsauswahl bieten Pakete und Zusatzleistungen statt einzelner Module/Lizenzen.
- Ladeinfrastruktur: 8 € netto pro Ladepunkt und Monat für neue Verkäufe; bestehende Verträge und Preise bleiben unverändert.
- Remote-Support-Flatrate für direkte Kunden; ohne Partnerpreis nicht im Partnerverkauf verfügbar.

## v1.15.0 – 30.10.2026
- Lizenzverkauf: Abrechnung je Modul/Paket oder Mengenlizenz einmalig, monatlich, quartalsweise oder halbjährlich; neue Verkäufe zeitanteilig als Entwurf.
- Partner-Endkundenrechnungen mit eigenen Absenderdaten, Nummernkreis, PDF, bewusster E-Mail-Freigabe und SEPA-Export. AICONO-Einkaufsentwürfe bleiben getrennt.
- Täglicher Abrechnungslauf holt fällige Zeiträume nach; bestehende Verträge werden nicht automatisch umgestellt.

## v1.14.0 – 29.10.2026
- Rechnungen im AICONO-GmbH-Branding: PDF mit allen Pflichtangaben, fortlaufender Rechnungsnummer und ausgewiesener Umsatzsteuer, Versand per E-Mail direkt aus dem Portal.
- Neu: freie Rechnungen mit eigenen Positionen an Kunden oder Partner; Absenderdaten unter „Rechnungsabsender“ pflegbar.
- Festgeschriebene Rechnungen sind unveränderlich, Korrektur nur per Storno. Lexware-Übertragung nur noch auf Wunsch je Rechnung.

## v1.13.2 – 29.10.2026
- Gebäudekomplex: Etagen und Grundrisse direkt unter jedem Gebäude aufklappbar.
- Bisherige Komplex-Etagen liegen im umbenennbaren Platzhalter „Gebäude 1 (bitte umbenennen)“; neue Komplexe erhalten ihn automatisch.
- Neu „Umbauen / Korrigieren“: Etage in Gebäude umwandeln, Etage verschieben, Gebäude in Etage umwandeln – Grundrisse, Räume und Zähler wandern mit.

## v1.13.1 – 28.10.2026
- Live und Staging angeglichen: Anleitungen für Mennekes AMTRON 4Business und ELMI All-in-One unter Ladeinfrastruktur → Einstellungen; bestehende Ladepunkte erscheinen als Zähler unter Messstellen.

## v1.13.0 – 28.10.2026
- Gebäudekomplex: Gebäude direkt auf der Komplex-Seite hinzufügen, zuordnen oder lösen.
- Neu: Kostenverteilung je Raum / Abteilung (eigener Zähler + Rest nach Fläche, gleichen Teilen oder ungeteilt), Summen je Ebene, Gebäude und Komplex, Export als CSV/PDF.

## v1.12.2 – 28.10.2026
- Behoben: Die Energieanalyse zeigt wieder Werte, auch wenn auf dem Server eine Auswertung fehlt.
- Einladungs- und Passwort-Links (seit v1.11.1) werden beim Update zuverlässig aktiv.

## v1.12.1 – 26.10.2026
- Behoben: Eigene Rollen wie „Endkunde“ sehen nur noch die freigegebenen Bereiche und können das Dashboard nur mit dem entsprechenden Recht anpassen.
- Tacho- und Kennzahl-Kacheln im Dashboard aktualisieren sich jetzt alle 15 Sekunden.

## v1.12.0 – 20.10.2026
- Neu: ELMI All-in-One (Schnellladestation mit Batteriespeicher) als Vorlage. Der Speicher lädt PV-Überschuss über den Loxone Miniserver; einstellbar, ob Auto oder Speicher zuerst lädt.
- Entladen ins Netz ist gesperrt; Entladen für den eigenen Verbrauch kann freigegeben werden.
- Handbuch: Schritt-für-Schritt-Anleitung für den Loxone Miniserver.

## v1.11.2 – 20.10.2026
- Gas- und Wasserzähler mit Impulsgeber zeigen unter „Aktuelle Werte“ jetzt den echten mittleren Durchfluss statt springender Werte.
- Zählerdialog weist darauf hin, wenn ein Gas-/Wasserzähler vermutlich ein Impulszähler ist und der Schalter noch fehlt.

## v1.11.1 – 14.10.2026
- Einladungs- und „Passwort vergessen“-Links funktionieren jetzt zuverlässig 7 Tage – auch wenn das Firmen-Postfach Links vorab automatisch prüft.
- Neu: „Startpasswort vergeben“ (Schlüssel-Symbol) in den Benutzerlisten. Der Nutzer meldet sich damit an und muss danach ein eigenes Passwort festlegen.

## v1.11.0 – 13.10.2026
- Live-Leistungen (z. B. Shelly) im Dashboard werden bei geöffneter Seite alle 10 Sekunden aktualisiert.
- Dashboard: neue Kachelbreiten 1/6, 1/4 und 3/4; neue Kachel „Ladestationen (Detail)“ mit Leistung, Status, Verbindung, Zählerstand und laufendem Ladevorgang je Ladepunkt.
- Energieanalyse: gewählte Auflösung wird immer eingehalten, neu „15 Minuten“; Jahreslastgang im 15-Minuten-Raster als CSV exportierbar.
- Meldung „Sensor nicht gefunden“ erscheint erst bei dauerhaft fehlendem Sensor, nennt den Zählernamen und verschwindet automatisch, wenn der Sensor wieder da ist.

## v1.10.0 – 13.10.2026
- Ladepunkte erscheinen automatisch als Stromzähler im Energiemonitoring (Kennzeichnung „Ladepunkt“) mit Live-Leistung, Zählerstand, Verlauf, Widgets, Export, Alarmen und Kosten. Vorhandene Messwerte der Ladestationen wurden übernommen.

## v1.9.0 – 09.10.2026
- Rechnungen entstehen automatisch als Entwurf: Einrichtungsgebühr bei neuen Kunden, anteiliger erster Monat bei Paketbuchung, Freischaltgebühr bei Partner-Freischaltung. Freigabe an Lexware weiterhin per Button.
- Partnerkunden mit Paketen werden an den Partner zum Einkaufspreis berechnet; Endkunden sehen diese Rechnungen nicht.
- Rechnungsübersicht: Filter Monatlich / Einmalig / An Partner.
- An Lexware übergebene Rechnungen enthalten jetzt alle Positionen inkl. Rabatte und Ladepunkte.
- Einrichtungsassistent: „Abbrechen“ führt jetzt zuverlässig ins Dashboard, statt den Assistenten erneut zu öffnen.

## v1.8.1 – 09.10.2026
- Aktive Lizenzen und Gain-Sharing haben eigene Symbole. Modulpreise und Bundles stehen gemeinsam unter „Module & Bundles“ mit zwei Reitern und unterschiedlichen Symbolen.

## v1.8.0 – 09.10.2026
- Neue Paketpreise (Basis + 6 Pakete) mit unverbindlicher Preisempfehlung und Partner-Einkaufspreis.
- Angebotsrechner mit Paketen, Liegenschaften, Ladepunkten und Ladevorgängen; Rabatt auf UVP und Aufschlag auf EK; Warnung unter EK.
- Pakete je Kunde buchen; Monatsübersicht je Partner. Bestehende Kunden behalten ihre Module und Preise.

## v1.7.2 – 08.10.2026
- Passwort direkt im Profil ändern (aktuelles und neues Passwort), ohne Umweg über E-Mail.
- Links in Passwort-E-Mails führen immer auf die richtige AICONO-Adresse.
- Passwörter aus bekannten Datenlecks werden abgelehnt; neue Passwörter brauchen mind. 8 Zeichen mit Buchstabe und Ziffer.

## v1.7.1 – 07.10.2026
- Portal-Rollen: Übersicht aller Teammitglieder mit Rollen, Status und letztem Login; Rollen per „Rollen bearbeiten“ anpassen. Der letzte Portal-Admin ist jetzt auch serverseitig geschützt.
- Portal-Rollen: Änderungsprotokoll zeigt, wer wann welche Rolle vergeben oder entzogen hat.

## v1.7.0 – 07.10.2026
- AICONO Portal → Rollen: Spalte „Admin“ in der Portal-Benutzerliste; Admins vergeben/entziehen Admin, Kaufmännisch und Technisch. Selbstentzug und Entzug des letzten Admins gesperrt.
- Partner-Rabatt-Anfragen: Partner-Admins fragen unter Partner-Portal → Abrechnung Rabatte für ein oder mehrere Module an (ein Kunde oder alle Kunden). AICONO Portal → Abrechnung: Freigabe ganz/teilweise oder Ablehnung mit Notiz; Freigabe legt Kundenrabatte an.

## v1.6.9
- Einladungslinks sind robuster: Der Link bleibt gültig, bis das Passwort wirklich gespeichert wurde. Doppelklicks oder Abbrüche machen ihn nicht mehr kaputt. Verständliche Hinweise, wenn ein Link bereits verwendet oder abgelaufen ist.
- „Einladung erneut senden“ im AICONO Portal unter Benutzer.
- „Profil & Passwort“ ist jetzt auch im AICONO Portal und im Partner-Portal erreichbar.

## v1.6.8
- Unter Ladeinfrastruktur → Abrechnung gibt es jetzt einen Button „CSV-Export“ für Ladevorgänge und Rechnungen. Exportiert werden alle Einträge des gewählten Zeitraums und der Suche – direkt in Excel lesbar.

## v1.6.7
- Fallen Messwerte von Shelly-Zählern zeitweise aus (z. B. Internet- oder Serverausfall), werden die Lücken jetzt stündlich automatisch aus der Shelly Cloud nachgeladen. Nachgeladene Abschnitte zeigen den Stundenmittelwert.

## v1.6.6
- Dashboard-Widgets: Die gewählte Einheit (z. B. Watt oder Kilowatt) wird jetzt immer zuverlässig angewendet – auch nach einem Neuladen der Seite. Werte werden korrekt umgerechnet und im deutschen Zahlenformat angezeigt.

## v1.6.5
- Shelly-Messwerte bleiben im Tagesverlauf erhalten, auch wenn niemand eingeloggt ist.
- Weniger Abfragen bei Shelly verhindern wechselnde „Sync-Fehler“-Hinweise.
- Tacho und Kennzahl zeigen bei Leistung den aktuellen Wert; Verläufe in Watt werden korrekt dargestellt.

## v1.6.4
- Partner-Portal zeigt die Module der Kunden wieder korrekt; im AICONO Portal freigegebene Partner-Module bleiben nach erneutem Öffnen erhalten.

## v1.6.3
- Dashboard-Grafiken zeigen jetzt deutlich an, wenn ein Zähler keine gespeicherten Werte liefert.
- Portal-Admins können Module eines Kunden direkt freischalten.
- Das Änderungsprotokoll der Remote-Sitzungen wird nach dem Update auch auf Live angezeigt.

## Oktober 2026
- **v1.6.2:** Die Portal-Benutzerliste zeigt wieder Benutzer und ihre Partner-Zugehörigkeit. Einheitliche Bezeichnungen: Portal-Admin, Partner-Admin und Kunden-Admin; Zugriffsrechte bleiben unverändert.
- **v1.6.1:** Die Roadmap ist nur noch im Testsystem sichtbar und hat den Status „Wartet auf Nutzer“. Benutzer, die einziger Partner-Admin waren, lassen sich wieder löschen.
- **v1.6.0 – AICONO Portal:** Der Portal-Admin-Bereich heißt jetzt AICONO Portal und ist übersichtlich in Übersicht, Kaufmännisch, Technisch und Verwaltung gegliedert. Mitarbeiter erhalten gezielt die Rolle Kaufmännisch oder Technisch und sehen nur ihre Bereiche.
- **v1.5.0 – Einheitspreise & Abo-Belege:** Alle Kunden zahlen denselben Modulpreis; Nachlässe gibt es über Rabatte und Promotionen. Ergibt eine Monatsabrechnung 0 €, wird keine Rechnung erstellt, sondern ein Abo-Beleg, der nicht an die Buchhaltung geht.
- **v1.4.2 – Rollen sauber getrennt:** In einem Mandanten werden Personen jetzt „entfernt“ statt gelöscht; Konto und weitere Rollen bleiben erhalten. „EMS öffnen“ öffnet den eigenen Mandanten direkt. Modul-Schalter für Partner reagieren sofort und melden Fehler.
- **v1.4.1 – Zähler-Verknüpfung:** Datengateway und Sensor eines Geräts bleiben nach dem Speichern zuverlässig erhalten, sodass wieder Messwerte ankommen. Der irreführende Hinweis „Keine Zähler angelegt“ erscheint nicht mehr, wenn Gateway-Zähler vorhanden sind.
- **v1.4.0 – Ladeleistung & Lastgang:** Neues Dashboard-Feld zeigt die aktuelle Ladeleistung jedes Ladepunkts (einblenden über „Im Dashboard anzeigen“ unter Ladeinfrastruktur). In der Energieanalyse lässt sich der Jahreslastgang in 15-Minuten-Werten als Excel exportieren. Bei Geräten kann der Sensor neu gewählt werden, alte Integrationen lassen sich löschen, nach einer Remote-Sitzung kehren Sie in Ihren Ausgangsbereich zurück, und Partner-Module lassen sich wieder speichern.
- **v1.3.2 – Korrekturen:** Im Remote-Verlauf werden die Änderungen der Support-Sitzung wieder angezeigt. Die Ladepunkt-Übersicht zeigt nicht mehr „Belegt“, wenn die Wallbox „frei“ meldet. Hängengebliebene Ladevorgänge ohne Energie werden automatisch abgeschlossen.
- **v1.3.1 – Remote & Einladungen:** Ist „Remote-Zugriff erlauben“ ausgeschaltet, kann sich niemand mehr per Remote einwählen; beim Ausschalten wird eine laufende Sitzung sofort beendet. Angemeldete Nutzer erscheinen nicht mehr zusätzlich als offene Einladung.
- **v1.3.0 – Ladepunkte & Rabatte überarbeitet:** Der Preis je aktivem Ladepunkt steht jetzt als Unterpunkt unter „Ladeinfrastruktur“. Rabatte vergeben Sie direkt in der Modulzeile des Kunden – auch für Bundles, mit Laufzeit in Monaten oder Jahren, monatlich, per Vorkasse oder als Einmalzahlung.
- **v1.2.1 – Einladungen repariert:** Bereits registrierte Personen (z. B. ein Mitarbeiter eines Kunden) können wieder zusätzlich als Partner-User oder Admin eingeladen werden.
- **v1.2.0 – Ladepunkt-Gebühr:** Module können pauschal, pro aktivem Ladepunkt oder beides abgerechnet werden. Eine Vorschau zeigt, wie viele Ladepunkte aktiv sind und was das aktuell kostet.
- **Rabatte:** Für jedes Modul lassen sich Rabatte in Prozent oder Euro vergeben – dauerhaft oder befristet, z. B. 3 Monate Startpreis. Partner können das für ihre Kunden selbst tun.
- **Klare Versionsnummern:** Die Version heißt jetzt z. B. „v1.1.0“ (Major = große Umstellung, Minor = neue Funktionen, Patch = Fehlerbehebung). Die technische Build-Kennung steht nur noch im Hintergrund.
- **Benutzerhandbuch aktualisiert:** Neues Kapitel „Konto, Rollen & Support“ sowie Ergänzungen zu Energieanalyse und Ladepunkten.
- **Versionsanzeige synchron:** Unter Hilfe & Support sehen Sie oben rechts jetzt dieselbe Versionsnummer wie in der Seitenleiste; der Versionsverlauf enthält den neuen Eintrag v1.1.0.
- **Firmenname geschützt:** Den Firmennamen ändern nur Administratoren des Mandanten, Partner-Admins oder AICONO-Portal-Admins.
- **Strengere Rechteprüfung:** Mandanten-Zuordnung und E-Mail eines Kontos ändern nur noch AICONO-Portal-Admins; E-Mail-Vorlagen bearbeiten nur Administratoren.
- **Gesperrt heißt jetzt wirklich gesperrt:** Gesperrte Benutzer können sich nicht mehr anmelden und werden aus laufenden Sitzungen abgemeldet.
- **Bereichswechsel immer oben rechts:** Der Umschalter Portal-Admin / Kaufmännisch / Technisch sitzt jetzt in allen Bereichen an derselben Stelle – in einer eigenen schmalen Kopfleiste, sodass er keine Seiteninhalte mehr verdeckt.
- **Portal-Admin-Verwaltung ohne Konsole:** Portal-Admin-Rollen lassen sich unter Rollen & Rechte entziehen, Plattform-Benutzer unter Benutzer löschen – jeweils mit Sicherheitsabfrage. Der letzte Portal-Admin ist geschützt.
- **Jede Grafik mit eigenem Zeitraum:** Im Dashboard ändert der Zeitraum nur noch die jeweilige Grafik und bleibt gespeichert.
- **Neue Energieanalyse:** Unter Energiedaten → Energieanalyse vergleichen Sie beliebige Messstellen, Zeiträume (z. B. Vorjahr), sehen Heatmap und Dauerlinie, beziehen Werte auf m² oder Wetter und exportieren nach CSV/Excel. Mit „Link kopieren“ teilen Sie die Analyse mit Kollegen.
- **Ladestatus korrigiert sich selbst:** Neue Fernfunktion „Status abfragen“. Zeigt eine Ladestation länger als 2 Stunden „Lädt“, obwohl kein Ladevorgang läuft, fragt das System den echten Status automatisch neu ab.
- **Schneller Bereichswechsel:** Wer mehrere Rollen hat, wechselt mit einem Klick zwischen Portal-Admin, Partner-Portal und eigenem Energie-Dashboard.
- **Immer aktuell:** Im Benutzermenü und im Profil sehen Sie die App-Version. Gibt es eine neue Version, erscheint oben „Jetzt aktualisieren“ – kein Strg+F5 mehr nötig.
- **Fernwartung ohne Zeitdruck und nachvollziehbar:** Eine Remote-Sitzung läuft, bis sie beendet wird. Unter Hilfe → Remote-Support sehen Sie jetzt, wann und wie lange eine Sitzung stattfand und was dabei geändert wurde. Schalten Sie Remote-Support aus, endet eine laufende Sitzung sofort.
- **Ein Konto, mehrere Rollen:** Mit derselben E-Mail-Adresse können Sie Mandant, Partner und Administrator sein und oben links zwischen „Kaufmännisch" und „Technisch" wechseln.
- **Module für Ihre Kunden freigeben:** Partner können ihren Kunden jetzt selbst Module ein- und ausschalten – im Rahmen der für sie lizenzierten Module.
- **Bessere Lesbarkeit:** Der Bereichs-Umschalter ist deutlicher, und der Hinweis bei einer Fernwartung verdeckt keine Knöpfe mehr.
- **Klarere Meldungen:** Fehler bei Einladungen nennen jetzt den genauen Grund.

## September 2026
- „Passwort vergessen?" sitzt jetzt direkt unter dem Anmelde-Knopf.
- Neue Ladesäulen-Vorlage: Mennekes AMTRON 4Business 760.
- Gesamtübersicht aller Ladepunkte, Unterstützung für Impulszähler, einheitliche Einheiten (kWh, m³).
