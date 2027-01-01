#!/bin/sh
# Rebuild the website from the latest code on GitHub (main) and restart it.
# Usage on the server:  sh /opt/sanchari-site/update-site.sh
set -e
cd /opt/sanchari-site
REPO=https://github.com/indra9346/sancharitrips.git
rm -rf src.new && git clone --depth 1 -q "$REPO" src.new 2>/dev/null || { echo "Clone failed: the repo is private. Use the git archive upload in README.md instead."; exit 1; }
cp src/Dockerfile src.new/Dockerfile 2>/dev/null || cp src.new/deploy/aws/Dockerfile src.new/Dockerfile
rm -rf src.old && mv src src.old && mv src.new src
docker compose -f /opt/sanchari/docker-compose.yml --project-directory /opt/sanchari stop studio >/dev/null 2>&1 || true
docker build --secret id=siteenv,src=/opt/sanchari-site/site.env -t sanchari-site:latest src
cd /opt/sanchari && docker compose up -d site studio
echo "Website updated to $(cd /opt/sanchari-site/src && git log -1 --format='%h %s' 2>/dev/null)"
