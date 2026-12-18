---
name: Lademodi und Nutzung privat/öffentlich
description: Regeln für Lademodus je Anschluss, öffentliche Ladepunkte, Mindestleistung 6 A und die Markierung „geregelt durch Station“
type: feature
---
- Drei Lademodi je Anschluss: Sofortladen, PV-Überschuss, Min + PV. Modus gilt je Anschluss, ändern dürfen nur Tenant-Admins (Portal: Schreibrecht technisch).
- „PV-Überschuss“ gibt es nicht an Wallboxen ohne Ladeprofile.
- Umschalter privat/öffentlich je Ladepunkt ist Pflicht. Öffentlich = immer Sofortladen; PV-Modi und Günstig-Laden gesperrt, auch wenn die Gruppe sie einschaltet (Gruppe bleibt unverändert, Anzeige „ausgenommen (öffentlich)“). Die Einstellung steuert nur die Regelung, nicht Zugang, Abrechnung oder rechtliche Einstufung.
- Mindestleistung nie unter 6 A (dreiphasig 4.140 W), Wert in A daneben anzeigen. Einphasige Autos bekommen bei gleicher Grenze ein Drittel der Leistung: mehr Einspeisung, kein Netzbezug.
- Überschuss = Einspeisung + gemessene Ladeleistung der PV-Anschlüsse (frisch = höchstens 3 Minuten); ohne frischen Messwert halten, nur bei Netzbezug senken.
- ELMI-Funktionen dürfen durch Ladefunktionen nie beeinträchtigt werden. Derselben Station nie OCPP-Ladeprofile und Regelung über 1200 zugleich; Doppel-Einträge werden ausdrücklich markiert, nie über den Namen erkannt, in Live nur gemeldet.
- „PV-Überschuss“ beim Kunden erst mit Start-/Stopp-Verzögerung einschalten.
- Reihenfolge: Teil A (v1.65.0), B (OCPP + Modbus, Zusammenführen), C (Vorlagen), D (statisches Lastmanagement), jeweils nur Staging, nach jedem Teil Testergebnis und ELMI-Vergleich vorher/nachher.
