#!/bin/sh
# Build the website image on this PC (not on the 2 GB server, where a build slows the live site)
# and load it onto the server. Run from the repo root in Git Bash, with Docker Desktop running:
#   sh deploy/aws/ship-from-pc.sh
set -e
KEY=~/.ssh/sanchari-lightsail.pem
HOST=ubuntu@15.252.150.254
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git archive --format=tar HEAD | tar -x -C "$TMP"
cp deploy/aws/Dockerfile "$TMP/Dockerfile"
# The site's settings (with secrets) come from the server for the build only, and are deleted after.
ssh -i $KEY $HOST 'sudo cat /opt/sanchari-site/site.env' > "$TMP/.site.env"
DOCKER_BUILDKIT=1 docker build --platform linux/amd64 --secret id=siteenv,src="$TMP/.site.env" -t sanchari-site:latest "$TMP"
rm -f "$TMP/.site.env"
docker save sanchari-site:latest | gzip -1 | ssh -i $KEY $HOST 'gunzip | sudo docker load'
ssh -i $KEY $HOST 'cd /opt/sanchari && sudo docker compose up -d site studio && sleep 8 && for p in / /trips /calendar /offers /about /contact /safety; do curl -s -o /dev/null -w "$p %{http_code} %{time_total}s\n" https://www.sancharitrips.com$p --max-time 60 || true; done'
echo "Website updated to $(git log -1 --format='%h %s')"
