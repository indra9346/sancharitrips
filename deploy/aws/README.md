# Sanchari on AWS Lightsail (since 1 January 2027)

The website **and** its database run on one AWS Lightsail server in Mumbai. Vercel and
Supabase cloud are no longer used: both free plans were blocked (Supabase cached-egress quota,
Vercel Hobby "Fluid Active CPU"), and neither takes UPI. AWS India bills by UPI.

## The server

| What | Value |
| --- | --- |
| AWS account | 789767951132, region `ap-south-1` (Mumbai), **Free plan** ($100 credit, ends **1 Jul 2027**) |
| Instance | Lightsail `sanchari-db`, Ubuntu 24.04, 2 GB RAM, 2 vCPU, 60 GB SSD, `small_3_1` ($12/month) |
| Static IP | `sanchari-db-ip` = **15.252.150.254** |
| Open ports | 22 (SSH), 80, 443 |
| SSH | `ssh -i ~/.ssh/sanchari-lightsail.pem ubuntu@15.252.150.254` (key: Lightsail default key pair for ap-south-1, downloadable with `aws lightsail download-default-key-pair`) |
| Memory | 2 GB RAM + 6 GB swap (`/swapfile`, `/swapfile2`) |

**Before 1 Jul 2027 the owner must upgrade the AWS account to a paid plan** (AWS Billing →
"Upgrade plan"). Free-plan accounts are closed when the plan ends. After that the server costs
about $12 + 18% GST per month. New free-plan accounts could not create the 4 GB plan.

## What runs there (Docker Compose, project folder `/opt/sanchari`)

Official self-hosted Supabase (`github.com/supabase/supabase/docker`, images pinned in
`docker-compose.yml`), plus the website:

- `supabase-db` (Postgres 17), `supabase-auth` (GoTrue), `supabase-rest` (PostgREST),
  `supabase-storage` (files on disk in `volumes/storage`), `supabase-imgproxy`, `supabase-meta`,
  `supabase-studio`, `supabase-envoy` (API gateway), `supabase-caddy` (HTTPS, Let's Encrypt).
- Switched off (not used by the site): realtime, edge functions, supavisor
  (`docker-compose.sanchari.yml` gives them an unused profile).
- `sanchari-site`: this Next.js app (`docker-compose.site.yml`, image `sanchari-site:latest`
  built from `deploy/aws/Dockerfile`).

`COMPOSE_FILE` in `/opt/sanchari/.env` lists all overlay files, so plain `docker compose ...`
in `/opt/sanchari` manages everything.

### Addresses

| Address | Goes to |
| --- | --- |
| https://www.sancharitrips.com | website (canonical) |
| https://sancharitrips.com | 301 to www |
| https://15-252-150-254.sslip.io | Supabase API (`/rest/v1`, `/auth/v1`, `/storage/v1`) = `NEXT_PUBLIC_SUPABASE_URL`; other paths = Studio behind a password (`DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD` in `/opt/sanchari/.env`) |
| https://www.15-252-150-254.sslip.io | website (test address) |

Caddy config: `/opt/sanchari/volumes/proxy/caddy/Caddyfile` (site blocks appended from
`deploy/aws/Caddyfile.site`). DNS is at GoDaddy: `A @ 15.252.150.254`, `CNAME www sancharitrips.com`.

### Secrets (never commit, never paste in chat)

- `/opt/sanchari/.env`: Supabase secrets (Postgres password, JWT secret, anon and service-role
  keys, Studio password), all freshly generated on 1 Jan 2027.
- `/opt/sanchari-site/site.env`: the website's settings (`NEXT_PUBLIC_SITE_URL`,
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SANCHARI_SUPABASE_SECRET_KEY`,
  `PAYMENT_PROVIDER=upi`, `BOOKING_LOOKUP_SECRET`, `VERCEL_ENV=production` so robots/IndexNow
  behave as on Vercel). Used at build time (BuildKit secret) and at run time (`env_file`).
- The laptop's `.env.local` points at the same server (old cloud values kept in
  `.env.local.supabase-cloud`). It is the **live** database: no test bookings from a local copy.

## Everyday tasks

Publish the latest code from GitHub `main` (the repo is public, so the server can clone it):

```sh
ssh -i ~/.ssh/sanchari-lightsail.pem ubuntu@15.252.150.254
sh /opt/sanchari-site/update-site.sh      # ~10 min: clone, build, restart the site
```

If the build fails, the running site keeps going (the old image stays until the new one is
built). `src.old` holds the previous source.

Other commands (in `/opt/sanchari`):

```sh
docker compose ps                         # health of every service
docker logs --tail 100 sanchari-site      # website log
docker compose restart site               # restart the website
free -m; df -h /                          # memory and disk
```

## Backups

- `/opt/sanchari-site/backup.sh`, run by `/etc/cron.d/sanchari-backup` every night at 02:30 IST:
  full `pg_dumpall` + a tar of uploaded files, kept 14 days in `/opt/backups` (`backup.log`).
- Copy one to the PC now and then:
  `scp -i ~/.ssh/sanchari-lightsail.pem "ubuntu@15.252.150.254:/opt/backups/db-*.sql.gz" db-backup/`
  (`db-backup/` is git-ignored: it holds customer data).
- Lightsail snapshot `sanchari-db-2gb-202701012017` (whole server, 1 Jan 2027) can be deleted
  once everything has run well for a week (it costs a little storage).

## How the move was done (for reference)

1. Supabase dashboard (paused project) → Download backups: `db_cluster-30-12-2026@00-08-02.backup.gz`
   and `dzkzkavadmlobdmstioj.storage.zip` (in `db-backup/` on the owner's PC).
2. Replaced `https://dzkzkavadmlobdmstioj.supabase.co` with the new URL inside the dump (534 places,
   photo links), started only `db`, dropped the fresh `auth` and `storage` schemas, restored the
   dump with `session_replication_role=replica`. Only "already exists" messages; every table's row
   count matched the dump (64 tables).
3. Started the rest; GoTrue and Storage found their migrations already applied. Uploaded the 84
   files through the Storage API (upsert). All links used by trips, offers and settings open; the
   95 broken links are only in `audit_logs` history (files deleted before the move).
4. Built the site on the server, added Caddy site blocks, switched GoDaddy DNS.
