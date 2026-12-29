# Sanchari Trips — Handover for the next agent or developer

Written 23 December 2026. Read this first, then `AGENTS.md` (Next.js 16 rules) and `README.md`.
This file explains what the website is, how it is built, what was done up to now, what is
**unfinished or blocked**, and exactly how to continue safely.

---

## 0. Read first: what is urgent right now

1. **Supabase is blocked (since 23 Dec 2026, morning IST).** Every database request answers
   `402 "Service for this project is restricted … exceed_cached_egress_quota"`. The free plan's
   5 GB "cached egress" (files sent out: photos, videos, GIFs) ran out.
   - Effect: bookings, payments, My Trips sign-in, enquiry and "Notify me" forms, and Admin do
     not work. Visitors still see pages from Vercel's saved copies (frozen as last built).
   - Fix (owner only, it is billing): Supabase dashboard → organisation → Billing → upgrade to
     **Pro** ($25/month, 250 GB egress). The spend cap exists only on Pro; turning it off removes
     the hard stop. On the Free plan there is no spend cap to remove.
   - Check from a terminal (read only): request `GET {NEXT_PUBLIC_SUPABASE_URL}/rest/v1/trips?select=slug&limit=1`
     with the anon key: `402` = still blocked, `200` = back.
2. **Maintenance mode is on, by itself, while Supabase does not answer** (23 Dec 2026).
   - `src/lib/maintenance.ts` + `src/components/maintenance/`: a small strip under the menu ("Site under
     maintenance", days left), trips stay open to browse, the booking form becomes "Book on WhatsApp"
     (date, seats, pick-up, total written into the message; nothing is saved), enquiry forms become a
     WhatsApp card, `/api/bookings/hold` answers 503. Controls: Admin → Overview → Database & hosting →
     Maintenance notice (automatic / show now / never, heading, message, "back by" day, pause booking).
   - Trips come from Supabase → Vercel Blob backup → `src/lib/data/recovered.json` (the 31 real trips,
     read back from the live pages on 23 Dec; photos in `public/recovered`). The last one is only used
     until the Blob backup has saved once. The owner's policy, FAQ, blog and home page wording was not
     recoverable: defaults or a "back after the upgrade" line show until Supabase returns.
   - When Supabase answers `200`: pages rebuild within 5 minutes and the strip leaves by itself. Check the
     home page, a trip page, a booking, and that "Automatic backup" shows "saved …" in Admin. Add any
     WhatsApp bookings taken meanwhile by hand, so their seats are not sold twice.
3. **Data the owner should fix in Admin** (found, not changed by the agent):
   - Udupi 24–25 Dec 2026 is a *private whole-car* date (`private_charter`), but the home "Next
     trip" card offers it as "6 seats open". Decide the date type in Admin → Dates & seats.
     (Home picks the first date with seats regardless of type: consider excluding
     `private_charter` from `openDates` in `src/app/(store)/page.tsx` once the owner confirms.)
   - Badami, Pattadakal & Aihole has the two **Kabini** photos as its gallery photos.
   - Hanging name tags were switched **off** in Admin → Card designs on 22 Dec (13:02 IST) by staff.

4. **SEO (29 Dec 2026).** Admin → SEO & Google tag (`SeoManager.tsx`): Google tag (paste the whole gtag or the
   `G-` ID), ownership codes, own title/description per page (`seo` setting, `lib/seo-settings.ts`, applied by
   `seoMetadata` in `lib/page-seo.ts`; use it instead of `pageMetadata` for public pages). Each video has a watch
   page `/videos/<slug>` (`lib/site-videos.ts`); decorative films send `X-Robots-Tag: noindex` (next.config.ts).
   The sitemap lists trip photos and videos. No GA4 ID is set yet (needs the owner's ID).

---

## 1. The business and the site

- **sancharitrips.com**: small-group road trips from Bengaluru, max 6 travellers per car, scheduled
  dates (join with 1–5 seats) or the whole car privately. Full payment only (UPI; Razorpay optional).
- Bilingual: English + Kannada (switch in the header).
- People: owner/team (Admin); partner "Basavaraj (Dr Bro)" sends requirement briefs on WhatsApp
  (the 21 Dec brief and the 22 Dec "developer-prompt-new-improvements-only.md" are both
  implemented, see §5; the briefs themselves are not stored in this repo).

## 2. Stack and accounts (no secrets here)

| Part | What | Where |
| --- | --- | --- |
| App | Next.js **16.4.6** App Router, React 19.3, TypeScript, Tailwind 4, Zod 4 | this repo |
| Database, auth, file storage | Supabase (Postgres + RLS + Storage bucket `media`) | env `NEXT_PUBLIC_SUPABASE_URL` |
| Hosting | Vercel team `indras-projects-9e694cd4` (id `team_udC68jjQ0LrcS27r8L1qVPLB`), project `sancharitrips` (id `prj_TAW9fklsgsfWkFF49kjxZIBMFfPL`), region `syd1` | deploys from GitHub `indra9346/sancharitrips` branch `main` |
| Backup storage | Vercel Blob store `sanchari-backup` (id `store_zX8BfEZ7szSFSBcq`, private, syd1); env `BLOB_READ_WRITE_TOKEN` set by Vercel | created 23 Dec 2026 |
| Git remotes | `origin` pushes to **both** `sancharitripsofficial-lab/mycodebase` and `indra9346/sancharitrips`; `deploy` = indra9346 | `git push origin main` |

Other Vercel accounts the owner has — **do not move the site there**:
- `sanchari6` ("Sanchari"): Hobby, **paused** by Vercel until 2 Jan 2027 (Hobby fair-use, Fast
  Origin Transfer). Old project, no production deployment.
- `softgenie`: Hobby. Vercel Hobby is for personal, non-commercial use; this is a business.

Environment variables (names only; values live in Vercel / `.env.local`, never commit them):
`NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
SANCHARI_SUPABASE_SECRET_KEY, PAYMENT_PROVIDER, NEXT_PUBLIC_WHATSAPP_SUPPORT_NUMBER,
BOOKING_LOOKUP_SECRET, BLOB_READ_WRITE_TOKEN` (+ optional Razorpay, WhatsApp Cloud, Resend, ADMIN_HOST).

**Warning:** `.env.local` points at the **live** Supabase database. Never submit bookings,
enquiries or forms from a local copy. Read-only checks are fine.

## 3. How to work on it

```bash
npm install
npx tsc --noEmit                 # types
npx vitest run                    # ~770 tests; on a slow machine split:
npx vitest run --shard=1/2 --hookTimeout=60000 --testTimeout=60000
npx vitest run --shard=2/2 --hookTimeout=60000 --testTimeout=60000
npx next build                    # ~1–8 min; needs Supabase to answer (it prerenders trips)
git push origin main              # Vercel builds and publishes production automatically
```

- Tests that spin up a database in-process (`admin-content`, `owner-operations`, `promotions`,
  `coupons`, `customer-*`, `upi-payments`, `traveler-age`, `popup-pick-store`) fail with
  timeouts when the machine is busy. Re-run them alone with longer timeouts before believing a
  failure. Everything else failing is real.
- Before committing: `git checkout -- next-env.d.ts` (the dev server rewrites it).
- Commit messages end with the co-author line used in history.
- Rules from history: never add `loading.tsx` above public pages; every new visitor sentence needs
  Kannada (`src/lib/i18n/kn.json` exact texts, `src/lib/i18n/patterns.ts` patterns); site-wide
  seat wording only through `seatSummary` (`src/lib/trip-facts.ts`, enforced by a test);
  every tap-anywhere card has exactly one `card-tap-link` (test).
- Local preview: `.claude/launch.json` → `sanchari-prod` (next start on port 3011). Local
  `/_next/image` of Supabase photos returns 400 — local only, live is fine.

## 4. Where things are

- Store pages: `src/app/(store)/…` — home `page.tsx`, `trips`, `trips/[slug]`, `calendar`,
  `offers`, `karnataka*`, `weekend-trips-from-bangalore`, `private-car-trips`, `blog`, `safety`,
  `faqs`, `policies`, `about`, `contact`, `creators`, `my-trips`, `booking-lookup`.
  `layout.tsx` = header, festival parts, notices, chat, WhatsApp, motion; `template.tsx` = page
  change animation (React `ViewTransition`).
- Admin: `/admin` → `src/components/AdminConsoleClient.tsx` + `src/components/admin/*`.
- Data: `src/lib/data/repository.ts` (trips, settings), `promotions.ts`, `owner-ops.ts`,
  `customers.ts`; backup `backup.ts`.
- Settings are rows in `site_settings` (key → JSON); validated by
  `src/lib/admin/content-schemas.ts`; keys: `brand_identity, booking_policy, faqs, legal_drafts,
  social_links, home_page, assistant, translations_kn, blog_posts, site_media, developer_credit,
  analytics, ad_ticker, festival_themes, card_looks, customer_accounts, hosting` (+ trip_extras,
  confirmed_departures). Old saved values always merge with safe defaults (`merge…` functions).
- Database migrations: `supabase/migrations/*.sql` (latest `202612210001_media_gif.sql`).

## 5. What has been built (most recent first)

**Hosting safety (23 Dec, waiting to go live — see §0)**
- Photos/videos from Supabase Storage are served via `/media-cdn/…` on our own domain
  (`next.config.ts` rewrite + `x-vercel-enable-rewrite-caching`, CDN 30 days, `stale-if-error`).
  Visitor data is rewritten by `cdnDeep()` (`src/lib/media-cdn.ts`) in `getSiteSettings`,
  `getPublishedTripsWithDetails`, `getLivePromotions`. Admin keeps real Storage links.
- Automatic backup (`src/lib/data/backup.ts`): whenever Supabase answers, trips, settings and live
  offers are copied to Vercel Blob (max every 10 min per server). When Supabase fails, those
  readers return the copy with `fromBackup`; the layout shows "Online booking is paused… message
  us on WhatsApp". Switch + status: Admin → Overview → Database & hosting (`hosting.backupAuto`).
  Bookings/My Trips/Admin cannot use the backup (they need live data).
- Liquid-glass "Next trip" ticket on the home hero (`components/home/NextTripTicket.tsx`, CSS `.glass-ticket`).

**Partner list 22 Dec (`b2d970e`)**: `/calendar` departure calendar + nav link + List/Calendar
switch on `/trips` (`src/lib/calendar.ts`, `components/DepartureCalendar.tsx`; excludes hidden,
`private_charter`, ₹0 and sample dates); day plans keep one timing per line (`.day-plan`); a home
section per trip category; View all trips; mouse-drag rows; hero parallax; banner zoom; results
ease in after filters; pop-ups fade/scale; one floating chat entry (WhatsApp bubble only if Sandy is off).

**Motion (`121e92d`)**: sections arrive while scrolling (`components/motion/ScrollReveal.tsx`,
IntersectionObserver + scroll backup; CSS `[data-reveal]`), smooth page change, top loading bar
(`components/motion/NavProgress.tsx`). Admin → Card designs controls all three.
Lesson: CSS `animation-timeline: view()` was rejected because clipped wrappers left sections faded.

**Card designs (Admin → Card designs, `src/lib/card-looks.ts`, `CardLooksManager.tsx`)**:
colours/designs/patterns/motion per card kind; Layouts per section (row, grid, list, zig-zag,
feature, mosaic, timeline, stack, postcard, polaroid, ticket), sizes, columns, photo
shape/fit/focus/zoom, films, photo slideshow; row timing (seconds per card, slide speed,
per-section); banners (fit/focus/zoom/dim); hanging kraft name tags (images made in Google Flow:
`public/media/tags/`); page motion. Rows: `components/TripRow.tsx`, `CardSection.tsx`,
`TripRows.tsx`, `SoonRow.tsx` ("Re-opening soon" for trips with no open date).

**Other recent work**: date alerts in My Trips with sound/voice (`4aa332b`, `lib/date-alerts.ts`,
`components/DateAlerts.tsx`, Admin `DateAlertsPanel.tsx`); Database & hosting card; owner-only
test-booking removal (Admin → Overview, type DELETE; logged); booking form inline errors + sticky
total; festival themes with top-bar film strips (`public/media/festival/`, Admin → Festival
themes); My Trips customer accounts; offers, coupons, creators; SEO (sitemap, llms.txt,
structured data, Kannada).

## 6. Not done / ideas for next

1. Go live after Supabase returns (§0.2) and verify the backup fills.
2. Admin media library and Admin previews still load full files straight from Supabase; route
   them through `/media-cdn` too to save more egress.
3. Home "Next trip" ignores date type (see §0.3).
4. The festival "Christmas" theme ends 3 Jan 2027; check 2027 festival dates (Ugadi, Holi,
   Ganesha, Dasara, Deepavali) in Admin → Festival themes.
5. Weather API rate-limits (429) at build time: harmless (cards show no weather) but noisy;
   could cache per destination longer.
6. Consider Vercel Pro if traffic grows (the old `sanchari6` team was paused on Hobby fair use).

## 7. Safety rules for any agent

- Never enter passwords, card or bank details; billing (Supabase/Vercel plans) is the owner's job.
- Never change live Admin data (settings, dates, bookings) without the owner's explicit yes.
- Never send customer data to outside services; blur customer data in any shared screenshot.
- Before deleting anything you did not create, look at it and ask.
