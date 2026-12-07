#!/usr/bin/env bash
# =============================================================================
# Monatlicher Restore-Test: Spielt das neueste tägliche Backup von der Storage
# Box in einen frischen, vom Netz getrennten Wegwerf-Container ein und
# vergleicht Tabellenanzahl und Zeilenzahlen mit der Prüfliste vom Backup.
# Berührt die Live-Datenbank nicht.
# Aufruf: scripts/restore-test.sh
# =============================================================================
set -euo pipefail

ENV_FILE="${BACKUP_ENV_FILE:-/etc/aicono/backup.env}"
[ -f "$ENV_FILE" ] && { set -a; . "$ENV_FILE"; set +a; }

DB_CONTAINER="${DB_CONTAINER:-supabase-db}"
TEST_CONTAINER="aicono-restore-test"
DOCKER="${DOCKER:-docker}"
WORK="$(mktemp -d /var/tmp/aicono-restore.XXXXXX)"

log() { printf '[restore-test %s] %s\n' "$(date '+%d.%m.%Y %H:%M:%S')" "$*"; }
ping() { [ -n "${RESTORE_HEALTHCHECK_URL:-}" ] && curl -fsS -m 10 --retry 3 "${RESTORE_HEALTHCHECK_URL}${1:-}" >/dev/null 2>&1 || true; }

cleanup() {
  $DOCKER rm -f "$TEST_CONTAINER" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT
trap 'log "FEHLER - Restore-Test fehlgeschlagen."; ping /fail' ERR

: "${RESTIC_REPOSITORY:?Storage Box nicht eingerichtet (${ENV_FILE})}"
ping /start

log "1/5 Integrität des Backup-Archivs prüfen (Stichprobe 5 %)"
restic check --quiet --read-data-subset=5%

log "2/5 Neuestes tägliches Backup holen"
restic restore latest --host aicono-live --tag daily --target "$WORK" --quiet
DUMP="$(find "$WORK" -name '*.dump' | sort | tail -1)"
MANIFEST="${DUMP%.dump}-manifest.txt"
GLOBALS="${DUMP%.dump}-globals.sql.gz"
[ -f "$DUMP" ] && [ -f "$MANIFEST" ] || { log "Dump oder Prüfliste fehlt im Backup."; false; }
log "Backup: $(basename "$DUMP") ($(du -h "$DUMP" | cut -f1))"

log "3/5 Wegwerf-Container mit demselben Postgres-Image starten (ohne Netzwerk)"
IMAGE="$($DOCKER inspect -f '{{.Config.Image}}' "$DB_CONTAINER")"
$DOCKER rm -f "$TEST_CONTAINER" >/dev/null 2>&1 || true
$DOCKER run -d --name "$TEST_CONTAINER" --network none \
  -e POSTGRES_PASSWORD="$(openssl rand -hex 16)" "$IMAGE" >/dev/null
for i in $(seq 1 60); do
  $DOCKER exec "$TEST_CONTAINER" pg_isready -U postgres -q 2>/dev/null && break
  sleep 2
  [ "$i" = 60 ] && { log "Container wurde nicht bereit."; false; }
done
sleep 5   # Init-Skripte des Images (Rollen, Schemas) abschließen lassen
SU="supabase_admin"
$DOCKER exec "$TEST_CONTAINER" psql -U "$SU" -d postgres -c 'select 1' >/dev/null 2>&1 || SU="postgres"

log "4/5 Rollen und Daten einspielen"
# Bereits vorhandene Rollen/Schemas des frischen Images erzeugen erwartbare
# "already exists"-Meldungen; entscheidend ist der Vergleich in Schritt 5.
gunzip -c "$GLOBALS" | $DOCKER exec -i "$TEST_CONTAINER" psql -U "$SU" -d postgres -q > "$WORK/globals.log" 2>&1 || true
$DOCKER exec -i "$TEST_CONTAINER" pg_restore -U "$SU" -d postgres --clean --if-exists --no-comments \
  < "$DUMP" > "$WORK/restore.log" 2>&1 || true
errors="$(grep -c '^pg_restore: error' "$WORK/restore.log" || true)"
log "pg_restore-Meldungen: ${errors} (Details nur bei Abweichung relevant)"

log "5/5 Vergleich mit der Prüfliste"
q() { $DOCKER exec -i "$TEST_CONTAINER" psql -U "$SU" -d postgres -At -c "$1"; }
fail=0
while IFS='=' read -r key expected; do
  case "$key" in
    public_tables)
      actual="$(q "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relispartition")" ;;
    rows.*)
      actual="$(q "SELECT count(*) FROM public.${key#rows.}" 2>/dev/null || echo 'fehlt')" ;;
    *) continue ;;
  esac
  if [ "$actual" = "$expected" ]; then
    log "  OK      ${key}: ${actual}"
  else
    log "  ABWEICHUNG ${key}: erwartet ${expected}, wiederhergestellt ${actual}"
    fail=1
  fi
done < "$MANIFEST"

if [ "$fail" = 1 ]; then
  log "Restore-Test FEHLGESCHLAGEN. Letzte pg_restore-Fehler:"
  grep '^pg_restore: error' "$WORK/restore.log" | tail -20 || true
  ping /fail
  exit 1
fi
log "Restore-Test erfolgreich: Backup ist vollständig wiederherstellbar."
ping
