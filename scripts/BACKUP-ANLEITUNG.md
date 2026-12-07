# Backup Live-Server einrichten (Schritt für Schritt)

Diese Anleitung liegt bewusst unter `scripts/`, weil dieser Ordner beim Deploy von `main` erhalten bleibt.

## Was am Ende läuft

| Ebene | Was | Wohin | Aufbewahrung |
|---|---|---|---|
| Täglich 03:17 (Server-Zeit) | `scripts/backup-db.sh daily`: Datenbank-Dump, Rollen, Server-`.env`, hochgeladene Dateien | Storage Box, verschlüsselt (restic) + lokal | 7 tägliche, 4 wöchentliche, 6 monatliche; lokal 3 |
| Vor jedem Deploy | `scripts/backup-db.sh pre-deploy` (wird mit der Überarbeitung von `deploy.sh` eingebunden) | wie oben | letzte 10 |
| Ganzer Server | Hetzner-Backups | Hetzner | 7 Tage |
| Monatlich am 1. | `scripts/restore-test.sh`: neuestes Backup in Wegwerf-Container einspielen und mit Prüfliste vergleichen | – | – |

## 1. Prüfen, ob es schon eine Storage Box gibt

1. In der **Hetzner Console** (`console.hetzner.com`) anmelden, Projekt öffnen und links nach **„Storage Boxes“** schauen.
2. Bei älteren Konten zusätzlich im **Hetzner Robot** (`robot.hetzner.com`) → Menü **„Storage Box“** nachsehen.
3. Gegenprobe: in den Hetzner-Rechnungen nach einer Position „Storage Box“ (z. B. „BX11“) suchen.

Gibt es keine: in der Hetzner Console **„Storage Box erstellen“** → kleinste Größe (BX11) → **gleicher Standort wie der Live-Server** ist nicht nötig, ein anderer Standort schützt sogar besser gegen Rechenzentrumsausfälle → bei den Einstellungen **„SSH-Unterstützung“** und **„Externe Erreichbarkeit“** einschalten. Benutzername (`uXXXXXX`) und Adresse (`uXXXXXX.your-storagebox.de`) notieren.

## 2. Server mit der Storage Box verbinden

Alle Befehle als `root` auf dem Live-Server. `uXXXXXX` jeweils durch den echten Benutzernamen ersetzen.

Eigenen Schlüssel für die Storage Box erzeugen:
```bash
ssh-keygen -t ed25519 -f /root/.ssh/storagebox -N "" -C "aicono-live-backup"
```

Schlüssel auf die Storage Box übertragen (fragt einmal nach dem Storage-Box-Passwort):
```bash
cat /root/.ssh/storagebox.pub | ssh -p 23 uXXXXXX@uXXXXXX.your-storagebox.de install-ssh-key
```

Kurzname „storagebox“ einrichten:
```bash
printf 'Host storagebox\n  HostName uXXXXXX.your-storagebox.de\n  User uXXXXXX\n  Port 23\n  IdentityFile /root/.ssh/storagebox\n' >> /root/.ssh/config && chmod 600 /root/.ssh/config
```

Test (muss ohne Passwortabfrage eine Liste zeigen):
```bash
echo "ls" | sftp -q storagebox
```

## 3. restic und Verschlüsselungs-Passwort

restic installieren:
```bash
apt-get update && apt-get install -y restic
```

Passwort erzeugen und **einmal anzeigen**:
```bash
mkdir -p /etc/aicono && chmod 700 /etc/aicono && openssl rand -base64 32 > /etc/aicono/restic-password && chmod 600 /etc/aicono/restic-password && cat /etc/aicono/restic-password
```

**Das angezeigte Passwort jetzt an zwei Orten außerhalb des Servers speichern**, z. B. im Passwort-Manager der Firma und ausgedruckt im Tresor bzw. im Passwort-Manager einer zweiten Person. Ohne dieses Passwort sind die Backups wertlos, auch für uns.

Konfiguration anlegen (Vorlage aus dem Repository):
```bash
cp /opt/hub-smart-energy/scripts/backup/backup.env.example /etc/aicono/backup.env && chmod 600 /etc/aicono/backup.env
```

Archiv auf der Storage Box anlegen:
```bash
set -a; . /etc/aicono/backup.env; set +a; restic init
```

## 4. Erstes Backup von Hand

```bash
/opt/hub-smart-energy/scripts/backup-db.sh manual
```

Kontrolle, was auf der Storage Box liegt:
```bash
set -a; . /etc/aicono/backup.env; set +a; restic snapshots
```

## 5. Zeitplan einschalten

```bash
cp /opt/hub-smart-energy/scripts/backup/aicono-backup.cron /etc/cron.d/aicono-backup && chmod 644 /etc/cron.d/aicono-backup && cp /opt/hub-smart-energy/scripts/backup/aicono-backup.logrotate /etc/logrotate.d/aicono-backup
```

Am nächsten Morgen prüfen:
```bash
tail -20 /var/log/aicono-backup.log
```

## 6. Hetzner-Server-Backups

Hetzner Console → Projekt → Live-Server → Reiter **„Backups“** → **„Backups aktivieren“**. Kostet einen Aufschlag auf den Serverpreis und hält 7 tägliche Abbilder des ganzen Servers.

## 7. Erster Restore-Test von Hand

Braucht freien Platz in `/var/tmp` etwa in Größe des Dumps und startet kurz einen Wegwerf-Container ohne Netzwerk. Die Live-Datenbank wird nicht berührt.

```bash
/opt/hub-smart-energy/scripts/restore-test.sh
```

Erwartet: jede Zeile `OK` und am Ende „Restore-Test erfolgreich“.

## Überwachung (optional, empfohlen)

Bei einem Dienst wie Healthchecks.io je eine Prüfung für „Backup täglich“ (Intervall 1 Tag) und „Restore-Test monatlich“ anlegen und die Adressen in `/etc/aicono/backup.env` eintragen. Bleibt eine Meldung aus oder schlägt sie fehl, kommt eine E-Mail.

## Im Notfall: Datenbank wiederherstellen

Das ist **bewusst kein automatischer Schritt**, weil eine Wiederherstellung alle Daten seit dem Backup überschreibt. Ablauf nur nach Absprache:

1. Wartungsmodus bzw. Dienste stoppen, die schreiben (Worker, Ladeserver).
2. Gewünschten Stand wählen: `restic snapshots`, dann `restic restore <ID> --target /var/tmp/restore`.
3. Dump mit `pg_restore --clean --if-exists` in die Datenbank einspielen.
4. Prüfliste (`*-manifest.txt`) mit dem Ergebnis vergleichen, Dienste wieder starten.
