/**
 * Offers & ads: staff create them in the admin; the storefront shows the live ones.
 * Rules (dates, links, placements) are enforced by the database (migration
 * 202611130003_promotions.sql); visitors read through RLS and never see the counters.
 * Without a database (preview mode) offers live in memory so the screens can be tried.
 */
import { cdnDeep } from "@/lib/media-cdn";
import { loadBackup, saveBackup } from "@/lib/data/backup";
import { getPublishedTripsWithDetails } from "@/lib/data/repository";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";
import { offersWithOpenTrips } from "@/lib/offer-rules";
import { cleanPopupChoice, type PopupChoice } from "@/lib/popup-order";
import { createSupabaseAdminClient, createSupabasePublicClient } from "@/lib/supabase/server";
import type { StaffRole } from "@/lib/types";

export const PROMO_PLACEMENTS = ["top_bar", "home_banner", "trips_banner", "trip_page", "popup"] as const;
export type PromoPlacement = (typeof PROMO_PLACEMENTS)[number];
export type PromoMediaType = "none" | "image" | "video" | "youtube";
export type PromoTheme = "sunset" | "ocean" | "teal";

export const PLACEMENT_LABEL: Record<PromoPlacement, string> = {
  top_bar: "Thin bar above the menu (every page)",
  home_banner: "Big banner on the home page",
  trips_banner: "Banner on the All trips page",
  trip_page: "Banner on trip pages",
  popup: "Pop-up once per visitor",
};

/** What the website shows. */
export interface Promotion {
  id: string;
  title: string;
  message: string;
  badge: string;
  mediaType: PromoMediaType;
  mediaUrl: string;
  posterUrl: string;
  /** Optional wide copy of the video for wide places (banners); empty = main video everywhere. */
  wideMediaUrl?: string;
  ctaLabel: string;
  ctaUrl: string;
  placements: PromoPlacement[];
  /** The trip this offer is for (its button opens that trip's dates; on trip pages it shows only there). */
  tripId: string | null;
  /** That trip's page address, filled in when loading (never saved). */
  tripSlug?: string | null;
  /** That trip's name, filled in when loading (never saved): shown as "Only on <trip>". */
  tripTitle?: string | null;
  theme: PromoTheme;
  /**
   * The coupon from Creators & coupons this offer gives (null = none). With one, the discount the
   * banner promises really applies at payment, and the offer hides while the coupon can't be used.
   */
  couponId?: string | null;
  /** That coupon's code, filled in when loading for the website (never saved). */
  couponCode?: string | null;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  /** When staff made the offer. Only used to tell which pop-up offer is the newest (src/lib/popup-order.ts). */
  createdAt?: string | null;
}

/** What staff see in the admin. */
export interface AdminPromotion extends Promotion {
  isActive: boolean;
  viewCount: number;
  clickCount: number;
  createdAt: string;
  updatedAt: string;
}

export type PromotionInput = Omit<Promotion, "id"> & { id?: string | null; isActive: boolean };

interface Actor {
  userId: string | null;
  staffRole: StaffRole;
}

const PUBLIC_COLUMNS =
  "id, title, message, badge, media_type, media_url, poster_url, wide_media_url, cta_label, cta_url, placements, trip_id, coupon_id, theme, starts_at, ends_at, is_active, sort_order";

function hasDatabase(): boolean {
  return isSupabaseConfigured() && isServiceRoleConfigured();
}

function mapPromotion(r: Record<string, unknown>): Promotion {
  return {
    id: String(r.id),
    title: String(r.title),
    message: String(r.message ?? ""),
    badge: String(r.badge ?? ""),
    mediaType: (r.media_type as PromoMediaType) ?? "none",
    mediaUrl: String(r.media_url ?? ""),
    posterUrl: String(r.poster_url ?? ""),
    wideMediaUrl: String(r.wide_media_url ?? ""),
    ctaLabel: String(r.cta_label ?? ""),
    ctaUrl: String(r.cta_url ?? ""),
    placements: (Array.isArray(r.placements) ? r.placements : []) as PromoPlacement[],
    tripId: (r.trip_id as string | null) ?? null,
    tripSlug: ((r.trips as { slug?: unknown } | null)?.slug as string | undefined) ?? null,
    tripTitle: ((r.trips as { title?: unknown } | null)?.title as string | undefined) ?? null,
    theme: ((r.theme as PromoTheme) ?? "sunset") as PromoTheme,
    couponId: (r.coupon_id as string | null | undefined) ?? null,
    startsAt: (r.starts_at as string | null) ?? null,
    endsAt: (r.ends_at as string | null) ?? null,
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: typeof r.created_at === "string" ? r.created_at : null,
  };
}

function mapAdmin(r: Record<string, unknown>): AdminPromotion {
  return {
    ...mapPromotion(r),
    isActive: Boolean(r.is_active),
    viewCount: Number(r.view_count ?? 0),
    clickCount: Number(r.click_count ?? 0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

/** Is this offer showing on the website right now? */
export function isLiveNow(p: Pick<AdminPromotion, "isActive" | "startsAt" | "endsAt">, now = Date.now()): boolean {
  if (!p.isActive) return false;
  if (p.startsAt && Date.parse(p.startsAt) > now) return false;
  if (p.endsAt && Date.parse(p.endsAt) <= now) return false;
  return true;
}

export function promoStatus(p: AdminPromotion, now = Date.now()): "live" | "scheduled" | "ended" | "off" {
  if (!p.isActive) return "off";
  if (p.endsAt && Date.parse(p.endsAt) <= now) return "ended";
  if (p.startsAt && Date.parse(p.startsAt) > now) return "scheduled";
  return "live";
}

function byOrder(a: Promotion, b: Promotion): number {
  return a.sortOrder - b.sortOrder || a.title.localeCompare(b.title);
}

// ---------------------------------------------------------------------------
// Preview store (no database)
// ---------------------------------------------------------------------------

/**
 * Kept on globalThis (like demo-store.ts): the dev server loads this file once for the admin API and
 * once for the website pages, and both must see the same offers and the same pop-up pick.
 */
const globalForPreview = globalThis as unknown as {
  __sanchariPreviewOffers?: { offers: AdminPromotion[]; popupChoice: PopupChoice | null };
};
const previewState = (globalForPreview.__sanchariPreviewOffers ??= { offers: [], popupChoice: null });
const preview: AdminPromotion[] = previewState.offers;

/** Site setting that holds the owner's pop-up pick (site_settings is key → JSON: no migration needed). */
const POPUP_CHOICE_KEY = "offer_popup";

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------

/**
 * The offer the owner picked to pop up (Admin → Offers & ads → "Make this the pop-up"), or null when
 * the pop-up is automatic. Never throws: if it cannot be read the pop-up is automatic.
 */
export async function getPopupChoice(): Promise<PopupChoice | null> {
  if (!hasDatabase()) return previewState.popupChoice;
  try {
    const { data, error } = await createSupabasePublicClient().from("site_settings").select("value").eq("key", POPUP_CHOICE_KEY).maybeSingle();
    if (error) {
      console.error("[promotions] pop-up pick could not be read:", error.message);
      return null;
    }
    return cleanPopupChoice(data?.value);
  } catch (err) {
    console.error("[promotions] pop-up pick could not be read:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Every offer live right now (the website filters by placement). Never throws.
 * An offer made for one trip steps aside while that trip has no date open to book (lib/offer-rules).
 */
export async function getLivePromotions(): Promise<Promotion[]> {
  // Offer pictures and films come through our own CDN path (lib/media-cdn.ts), not Supabase.
  return cdnDeep(await liveOffersWithTrips());
}

async function liveOffersWithTrips(): Promise<Promotion[]> {
  const live = await withUsableCoupons(await loadLivePromotions());
  if (!live.some((p) => p.tripId)) return live;
  try {
    const { trips, isDemoFallback } = await getPublishedTripsWithDetails();
    // With a database, sample trips mean the trips could not be read: leave the offers as they are.
    if (isDemoFallback && hasDatabase()) return live;
    return offersWithOpenTrips(live, trips);
  } catch {
    return live;
  }
}

/** A coupon as the offers need it: can it be used right now, and is it for one trip only. */
export interface OfferCoupon {
  id: string;
  code: string;
  isActive: boolean;
  validFrom: string | null;
  validUntil: string | null;
  tripId: string | null;
  maxRedemptions: number | null;
  taken: number;
  minOrderPaise: number;
  label: string;
}

/** Can this coupon be applied today (on, started, not ended, not used up)? */
export function couponUsableNow(c: Pick<OfferCoupon, "isActive" | "validFrom" | "validUntil" | "maxRedemptions" | "taken">, now = Date.now()): boolean {
  if (!c.isActive) return false;
  if (c.validFrom && Date.parse(c.validFrom) > now) return false;
  if (c.validUntil && Date.parse(c.validUntil) <= now) return false;
  if (c.maxRedemptions !== null && c.taken >= c.maxRedemptions) return false;
  return true;
}

/** Public and creator coupons, for linking offers (server key: coupons are never public). */
export async function listOfferCoupons(): Promise<OfferCoupon[]> {
  if (!hasDatabase()) return [];
  const admin = createSupabaseAdminClient();
  const [{ data, error }, { data: used }] = await Promise.all([
    admin.from("coupons").select("id, code, kind, discount_type, discount_value, max_discount_paise, min_order_paise, is_active, valid_from, valid_until, trip_id, max_redemptions").order("created_at", { ascending: false }),
    admin.from("coupon_redemptions").select("coupon_id").in("status", ["held", "used"]),
  ]);
  if (error) {
    console.error("[promotions] coupons could not be read:", error.message);
    return [];
  }
  const taken = new Map<string, number>();
  for (const r of used ?? []) taken.set(String(r.coupon_id), (taken.get(String(r.coupon_id)) ?? 0) + 1);
  return (data ?? []).map((c) => {
    const value = Number(c.discount_value);
    const off =
      c.discount_type === "percent" ? `${value}% off` : c.discount_type === "flat" ? `₹${(value / 100).toLocaleString("en-IN")} off` : `${value} free seat${value === 1 ? "" : "s"}`;
    const min = Number(c.min_order_paise) > 0 ? `, min ₹${(Number(c.min_order_paise) / 100).toLocaleString("en-IN")}` : "";
    return {
      id: String(c.id),
      code: String(c.code),
      isActive: Boolean(c.is_active),
      validFrom: (c.valid_from as string | null) ?? null,
      validUntil: (c.valid_until as string | null) ?? null,
      tripId: (c.trip_id as string | null) ?? null,
      maxRedemptions: c.max_redemptions === null ? null : Number(c.max_redemptions),
      taken: taken.get(String(c.id)) ?? 0,
      minOrderPaise: Number(c.min_order_paise),
      label: `${off}${min}`,
    };
  });
}

/**
 * Offers that give a coupon: shown only while that coupon can be used, with its code filled in, so
 * the website never advertises a code that has ended or is switched off. Offers without a coupon are
 * untouched. If the coupons cannot be read, offers with a coupon step aside (safer than a dead code).
 */
async function withUsableCoupons(list: Promotion[]): Promise<Promotion[]> {
  if (!list.some((p) => p.couponId)) return list;
  let coupons: OfferCoupon[] = [];
  try {
    coupons = await listOfferCoupons();
  } catch (err) {
    console.error("[promotions] coupon check failed:", err instanceof Error ? err.message : err);
  }
  const byId = new Map(coupons.map((c) => [c.id, c]));
  return list.flatMap((p) => {
    if (!p.couponId) return [p];
    const c = byId.get(p.couponId);
    return c && couponUsableNow(c) ? [{ ...p, couponCode: c.code }] : [];
  });
}

/** Supabase failed: the offers from the backup's last good copy, still only those live right now. */
async function offersFromBackup(): Promise<Promotion[]> {
  const copy = await loadBackup<Promotion[]>("promotions");
  return Array.isArray(copy?.data) ? copy.data.filter((p) => isLiveNow({ ...p, isActive: true })) : [];
}

async function loadLivePromotions(): Promise<Promotion[]> {
  if (!hasDatabase()) {
    return preview.filter((p) => isLiveNow(p)).sort(byOrder);
  }
  try {
    const supabase = createSupabasePublicClient();
    const list = (columns: string) =>
      supabase.from("promotions").select(`${columns}, trips(slug, title)`).order("sort_order", { ascending: true }).limit(40);
    let { data, error } = await list(PUBLIC_COLUMNS);
    // Until migration 202611150001 (wide video) is applied, read the offers without that column.
    if (error && /wide_media_url/.test(error.message)) ({ data, error } = await list(PUBLIC_COLUMNS.replace(" wide_media_url,", "")));
    // Until migration 202612170001 (offer coupons) is applied, read the offers without that column.
    if (error && /coupon_id/.test(error.message)) ({ data, error } = await list(PUBLIC_COLUMNS.replace(" coupon_id,", "")));
    if (error) {
      console.error("[promotions] live list failed:", error.message);
      return offersFromBackup();
    }
    const live = (data ?? [])
      .map((r) => mapPromotion(r as unknown as Record<string, unknown>))
      .filter((p) => isLiveNow({ ...p, isActive: true }))
      .sort(byOrder);
    const made = await createdAtOf(live.map((p) => p.id));
    const out = live.map((p) => ({ ...p, createdAt: made.get(p.id) ?? null }));
    await saveBackup("promotions", out);
    return out;
  } catch (err) {
    console.error("[promotions] live list failed:", err);
    return offersFromBackup();
  }
}

/**
 * When each of these (live) offers was made. Visitors may read the display columns only, so this one
 * value comes through the server key. If it cannot be read, offers are ordered by start time alone.
 */
async function createdAtOf(ids: string[]): Promise<Map<string, string>> {
  const made = new Map<string, string>();
  if (ids.length === 0) return made;
  try {
    const { data, error } = await createSupabaseAdminClient().from("promotions").select("id, created_at").in("id", ids);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) if (typeof r.created_at === "string") made.set(String(r.id), r.created_at);
  } catch (err) {
    console.error("[promotions] made-on lookup failed:", err instanceof Error ? err.message : err);
  }
  return made;
}

export function forPlacement(list: Promotion[], placement: PromoPlacement, tripId?: string | null): Promotion[] {
  return list.filter(
    (p) => p.placements.includes(placement) && (placement !== "trip_page" || !p.tripId || p.tripId === tripId)
  );
}

/** Count a view or click (live offers only). Returns false when nothing was counted. */
export async function trackPromotion(id: string, kind: "view" | "click"): Promise<boolean> {
  if (!hasDatabase()) {
    const p = preview.find((x) => x.id === id && isLiveNow(x));
    if (!p) return false;
    if (kind === "view") p.viewCount += 1;
    else p.clickCount += 1;
    return true;
  }
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("promotion_track", { p_promotion_id: id, p_kind: kind });
  if (error) {
    console.error("[promotions] track failed:", error.message);
    return false;
  }
  return Boolean(data);
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export async function listPromotionsAdmin(): Promise<AdminPromotion[]> {
  if (!hasDatabase()) return preview.slice().sort(byOrder);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("promotions")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[promotions] admin list failed:", error.message);
    throw new Error("Could not load offers.");
  }
  return (data ?? []).map((r) => mapAdmin(r as Record<string, unknown>));
}

function cleanDbError(message: string | undefined): string {
  if (!message) return "Could not save the offer.";
  if (/wide_media_url/.test(message)) return "The wide video must be a video file from the media library (or an https:// link).";
  if (/media_url/.test(message)) return "The photo/video link must start with https:// or be a file from the media library.";
  if (/cta_url/.test(message)) return "The button link must start with / (a page on this site) or https://.";
  if (/promotions_button_pair/.test(message)) return "Give the button both a label and a link, or leave both empty.";
  if (/promotions_dates_order/.test(message)) return "The end date must be after the start date.";
  if (/placements/.test(message)) return "Choose at least one place to show the offer.";
  return message;
}

export async function savePromotion(input: PromotionInput, actor: Actor): Promise<AdminPromotion> {
  const row = {
    title: input.title,
    message: input.message,
    badge: input.badge,
    media_type: input.mediaType,
    media_url: input.mediaType === "none" ? "" : input.mediaUrl,
    poster_url: input.mediaType === "video" ? input.posterUrl : "",
    cta_label: input.ctaLabel,
    cta_url: input.ctaUrl,
    placements: input.placements,
    trip_id: input.tripId,
    coupon_id: input.couponId ?? null,
    theme: input.theme,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    is_active: input.isActive,
    sort_order: input.sortOrder,
    wide_media_url: input.mediaType === "video" ? (input.wideMediaUrl ?? "") : "",
  };

  if (!hasDatabase()) {
    const now = new Date().toISOString();
    const existing = input.id ? preview.find((p) => p.id === input.id) : undefined;
    const next: AdminPromotion = {
      ...mapAdmin({ ...row, id: existing?.id ?? crypto.randomUUID(), created_at: existing?.createdAt ?? now, updated_at: now }),
      viewCount: existing?.viewCount ?? 0,
      clickCount: existing?.clickCount ?? 0,
    };
    if (existing) Object.assign(existing, next);
    else preview.push(next);
    return next;
  }

  const admin = createSupabaseAdminClient();
  const write = (values: Record<string, unknown>) =>
    input.id
      ? admin
          .from("promotions")
          .update({ ...values, updated_by: actor.userId, updated_at: new Date().toISOString() })
          .eq("id", input.id)
          .select("*")
          .single()
      : admin
          .from("promotions")
          .insert({ ...values, created_by: actor.userId, updated_by: actor.userId })
          .select("*")
          .single();
  let { data, error } = await write(row);
  // Before migration 202611150001 (wide video) the column does not exist: save everything else.
  if (error && /wide_media_url/.test(error.message) && !row.wide_media_url) {
    const { wide_media_url: _skip, ...rest } = row;
    void _skip;
    ({ data, error } = await write(rest));
  }
  if (error || !data) throw new Error(cleanDbError(error?.message));
  await admin.from("audit_logs").insert({
    actor_user_id: actor.userId,
    actor_role: actor.staffRole,
    action: input.id ? "offer_updated" : "offer_created",
    entity_type: "promotion",
    entity_id: String(data.id),
    reason: `${input.isActive ? "On" : "Off"}: ${input.title}`,
    before_state: null,
    after_state: { title: input.title, placements: input.placements, starts_at: input.startsAt, ends_at: input.endsAt, coupon_id: input.couponId ?? null },
  });
  return mapAdmin(data as Record<string, unknown>);
}

export async function deletePromotion(id: string, actor: Actor): Promise<void> {
  if (!hasDatabase()) {
    const i = preview.findIndex((p) => p.id === id);
    if (i >= 0) preview.splice(i, 1);
    if (previewState.popupChoice?.promotionId === id) previewState.popupChoice = null;
    return;
  }
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("promotions").delete().eq("id", id).select("title").maybeSingle();
  if (error) throw new Error("Could not delete the offer.");
  if (!data) throw new Error("NOT_FOUND: That offer no longer exists.");
  await admin.from("audit_logs").insert({
    actor_user_id: actor.userId,
    actor_role: actor.staffRole,
    action: "offer_deleted",
    entity_type: "promotion",
    entity_id: id,
    reason: `Deleted: ${String(data.title)}`,
  });
  // A deleted offer cannot stay the picked pop-up: back to automatic. (Even if this fails the website
  // is fine: a pick whose offer is not live is ignored.)
  try {
    if ((await getPopupChoice())?.promotionId === id) await setPopupChoice(null, actor);
  } catch (err) {
    console.error("[promotions] could not clear the pop-up pick of a deleted offer:", err instanceof Error ? err.message : err);
  }
}

/**
 * Pick the one offer that pops up (its id), or go back to automatic (null). Picking the same offer
 * again is allowed and useful: the new time makes it pop up once more for every visitor.
 */
export async function setPopupChoice(promotionId: string | null, actor: Actor): Promise<PopupChoice | null> {
  const since = new Date().toISOString();
  if (!hasDatabase()) {
    if (promotionId && !preview.some((p) => p.id === promotionId)) throw new Error("NOT_FOUND: That offer no longer exists.");
    previewState.popupChoice = promotionId ? { promotionId, since } : null;
    return previewState.popupChoice;
  }
  const admin = createSupabaseAdminClient();
  let title = "";
  if (promotionId) {
    const { data, error } = await admin.from("promotions").select("title").eq("id", promotionId).maybeSingle();
    if (error) throw new Error("Could not read that offer.");
    if (!data) throw new Error("NOT_FOUND: That offer no longer exists.");
    title = String(data.title);
  }
  const { data: before } = await admin.from("site_settings").select("value").eq("key", POPUP_CHOICE_KEY).maybeSingle();
  const value = { promotionId, since };
  const { error } = await admin.from("site_settings").upsert({ key: POPUP_CHOICE_KEY, value, updated_by: actor.userId, updated_at: since });
  if (error) {
    console.error("[promotions] pop-up pick could not be saved:", error.message);
    throw new Error("Could not save which offer pops up.");
  }
  await admin.from("audit_logs").insert({
    actor_user_id: actor.userId,
    actor_role: actor.staffRole,
    action: promotionId ? "offer_popup_picked" : "offer_popup_automatic",
    entity_type: "site_settings",
    entity_id: POPUP_CHOICE_KEY,
    reason: promotionId ? `Pop-up: ${title}` : "Pop-up back to automatic",
    before_state: before?.value ?? null,
    after_state: value,
  });
  return cleanPopupChoice(value);
}
