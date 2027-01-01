#!/bin/sh
# Daily backup of the Sanchari database and uploaded photos/videos (run by cron at 02:30 IST).
# Keeps 14 days in /opt/backups. Copy one to your PC now and then (see deploy/aws/README.md).
set -e
D=/opt/backups; mkdir -p $D; T=$(date +%Y%m%d-%H%M)
docker exec supabase-db pg_dumpall -U supabase_admin | gzip > $D/db-$T.sql.gz
tar -czf $D/storage-$T.tar.gz -C /opt/sanchari/volumes storage
find $D -name 'db-*.sql.gz' -mtime +14 -delete
find $D -name 'storage-*.tar.gz' -mtime +14 -delete
echo "$(date) backup ok $(du -sh $D | cut -f1)" >> $D/backup.log
