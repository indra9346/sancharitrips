-- 17 Dec: crossed-out "offer" prices, and offers that carry a real coupon.
--
-- 1. trips.offer_price_paise: optional higher price shown crossed out next to the seat price
--    ("₹8,099 ₹6,599 18% off"). Display only: every booking is still priced by
--    base_price_paise / departures.price_override_paise exactly as before.
-- 2. departures.offer_price_paise: the same, for one date (wins over the trip's own).
-- 3. get_departure_availability also returns the date's offer price (new last column).
-- 4. promotions.coupon_id: an offer may point at a coupon from Creators & coupons, so a banner that
--    promises a discount really applies it at payment. While that coupon cannot be used (switched
--    off, ended, used up) the website hides the offer.
-- 5. Seed the owner's offer prices for the current trips (by web address; no-op when absent).

-- 1 -------------------------------------------------------------------------------------------
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS offer_price_paise INTEGER NULL;
ALTER TABLE public.trips DROP CONSTRAINT IF EXISTS trips_offer_price_above_seat;
-- Range only: "higher than the seat price" is checked by the admin form, and the website never
-- shows a crossed-out price that is not above what the visitor pays (lib/trip-price.ts).
ALTER TABLE public.trips ADD CONSTRAINT trips_offer_price_above_seat CHECK (
  offer_price_paise IS NULL OR offer_price_paise BETWEEN 1 AND 50000000
);

-- 2 -------------------------------------------------------------------------------------------
ALTER TABLE public.departures ADD COLUMN IF NOT EXISTS offer_price_paise INTEGER NULL;
ALTER TABLE public.departures DROP CONSTRAINT IF EXISTS departures_offer_price_check;
ALTER TABLE public.departures ADD CONSTRAINT departures_offer_price_check CHECK (
  offer_price_paise IS NULL OR offer_price_paise BETWEEN 1 AND 50000000
);

-- 3 -------------------------------------------------------------------------------------------
-- The return type changes, so the function is dropped and made again (same body + one column).
DROP FUNCTION IF EXISTS public.get_departure_availability(UUID);
CREATE FUNCTION public.get_departure_availability(p_trip_id UUID DEFAULT NULL)
RETURNS TABLE (
  departure_id UUID,
  trip_id UUID,
  departure_code TEXT,
  start_date DATE,
  end_date DATE,
  max_capacity INTEGER,
  min_occupancy INTEGER,
  departure_type TEXT,
  status TEXT,
  booking_cutoff_at TIMESTAMPTZ,
  preference_deadline_at TIMESTAMPTZ,
  price_override_paise INTEGER,
  seats_taken INTEGER,
  seats_remaining INTEGER,
  offer_price_paise INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH counts AS (
    SELECT
      d.id,
      COALESCE(COUNT(sa.id) FILTER (
        WHERE sa.allocation_status IN ('confirmed', 'operator_blocked')
           OR (sa.allocation_status = 'held' AND (sa.hold_expires_at IS NULL OR sa.hold_expires_at > now()))
      ), 0)::INTEGER AS taken
    FROM public.departures d
    LEFT JOIN public.seat_allocations sa ON sa.departure_id = d.id
    GROUP BY d.id
  )
  SELECT
    d.id AS departure_id,
    d.trip_id,
    d.departure_code,
    d.start_date,
    d.end_date,
    d.max_capacity,
    d.min_occupancy,
    d.departure_type,
    -- Badge computed live from seats, so an expired hold never leaves a stale "sold out".
    CASE
      WHEN d.status IN ('cancelled', 'completed') THEN d.status
      WHEN GREATEST(0, d.max_capacity - c.taken) = 0 THEN 'sold_out'
      WHEN GREATEST(0, d.max_capacity - c.taken) <= 2 THEN 'last_seats'
      WHEN GREATEST(0, d.max_capacity - c.taken) <= 4 THEN 'filling_fast'
      ELSE 'open'
    END AS status,
    d.booking_cutoff_at,
    d.preference_deadline_at,
    d.price_override_paise,
    c.taken AS seats_taken,
    GREATEST(0, d.max_capacity - c.taken) AS seats_remaining,
    d.offer_price_paise
  FROM public.departures d
  JOIN counts c ON c.id = d.id
  JOIN public.trips t ON t.id = d.trip_id
  WHERE d.is_published = true
    AND t.is_published = true
    AND (p_trip_id IS NULL OR d.trip_id = p_trip_id)
  ORDER BY d.start_date ASC;
$$;
REVOKE ALL ON FUNCTION public.get_departure_availability(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_departure_availability(UUID) TO anon, authenticated, service_role;

-- 4 -------------------------------------------------------------------------------------------
ALTER TABLE public.promotions ADD COLUMN IF NOT EXISTS coupon_id UUID NULL REFERENCES public.coupons(id) ON DELETE SET NULL;
GRANT SELECT (coupon_id) ON public.promotions TO anon, authenticated;

-- 5 -------------------------------------------------------------------------------------------
UPDATE public.trips t
SET offer_price_paise = s.offer_paise, updated_at = now()
FROM (VALUES
  ('chikmagalur-coffee-trails', 609900),
  ('coorg-rainforest-spice-drive', 909900),
  ('gokarna-coastal-headlands', 1059900),
  ('hampi-boulders-and-ruins', 909900),
  ('kumara-parvatha-trek-1-day-group-trip-from-bengaluru-sanchari-micro-trips', 559900),
  ('gangadikal-trek-mist-shola-trails', 609900),
  ('udupi-slow-coast', 809900),
  ('murudeshwara', 759900),
  ('badami-pattadakal-aihole-heritage-weekend', 859900),
  ('kabini-wildlife-escape', 859900),
  ('dandeli-river-adventure-jungle-escape', 859900),
  ('agumbe-rainforest-waterfall-escape-3d2n', 909900),
  ('jog-falls-sharavathi-2d1n', 659900)
) AS s(slug, offer_paise)
WHERE t.slug = s.slug
  AND t.offer_price_paise IS NULL
  AND s.offer_paise > t.base_price_paise;
