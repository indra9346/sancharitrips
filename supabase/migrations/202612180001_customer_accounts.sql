-- My Trips: a customer's account is simply every booking made with their phone number or email.
-- Nothing is copied or changed: this adds two lookup indexes, one read-only view (also used by
-- Admin → Customers) and one read-only function. Only the server (service_role) may use them.

CREATE INDEX IF NOT EXISTS bookings_account_email_idx
  ON public.bookings (lower(btrim(customer_email)));
CREATE INDEX IF NOT EXISTS bookings_account_phone_idx
  ON public.bookings (right(regexp_replace(customer_phone, '[^0-9]', '', 'g'), 10));

CREATE OR REPLACE VIEW public.customer_booking_rows WITH (security_invoker = true) AS
SELECT
  b.booking_reference, b.customer_name, b.customer_email, b.customer_phone, b.booking_mode,
  b.seats_requested, b.status, b.total_paise, b.amount_paid_paise, b.amount_due_paise,
  b.amount_refunded_paise, b.balance_due_at, b.hold_expires_at, b.created_at,
  t.title AS trip_title, t.slug AS trip_slug, t.is_published AS trip_published, t.hero_image_url AS trip_image_url, d.start_date, d.end_date,
  EXISTS (SELECT 1 FROM public.payments p WHERE p.booking_id = b.id AND p.status = 'submitted') AS payment_waiting,
  COALESCE((SELECT p.status = 'rejected' FROM public.payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1), false) AS payment_rejected,
  (SELECT count(*)::int FROM public.booking_travelers tr
    WHERE tr.booking_id = b.id AND (tr.age_years IS NULL OR tr.full_name ~ '^Traveller [0-9]$')) AS travellers_missing
FROM public.bookings b
JOIN public.departures d ON d.id = b.departure_id
JOIN public.trips t ON t.id = d.trip_id;
REVOKE ALL ON public.customer_booking_rows FROM PUBLIC, anon, authenticated;

-- p_email: lower case, trimmed. p_phone: the last 10 digits. Exact matches only, never patterns.
CREATE OR REPLACE FUNCTION public.customer_account_bookings(p_email TEXT, p_phone TEXT)
RETURNS TABLE (
  booking_reference TEXT,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  booking_mode TEXT,
  seats_requested INTEGER,
  status TEXT,
  total_paise INTEGER,
  amount_paid_paise INTEGER,
  amount_due_paise INTEGER,
  amount_refunded_paise INTEGER,
  balance_due_at TIMESTAMPTZ,
  hold_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  trip_title TEXT,
  trip_slug TEXT,
  trip_published BOOLEAN,
  trip_image_url TEXT,
  start_date DATE,
  end_date DATE,
  payment_waiting BOOLEAN,
  payment_rejected BOOLEAN,
  travellers_missing INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.* FROM public.customer_booking_rows b
  WHERE (p_email <> '' AND lower(btrim(b.customer_email)) = p_email)
     OR (length(p_phone) >= 8 AND right(regexp_replace(b.customer_phone, '[^0-9]', '', 'g'), 10) = p_phone)
  ORDER BY b.created_at DESC
  LIMIT 200;
$$;
REVOKE ALL ON FUNCTION public.customer_account_bookings(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_account_bookings(TEXT, TEXT) TO service_role;
