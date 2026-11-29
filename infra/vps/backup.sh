#!/bin/bash
# Backup diário dos bancos (cron 03:30). Guarda 14 dias em /opt/backups.
set -euo pipefail
d=/opt/backups; mkdir -p "$d"
f="$d/postgres-$(date +%F-%H%M).sql.gz"
docker exec stack-postgres-1 pg_dumpall -U postgres | gzip -9 > "$f"
find "$d" -name 'postgres-*.sql.gz' -mtime +14 -delete
