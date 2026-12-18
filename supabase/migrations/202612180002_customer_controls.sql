-- Admin → Customers: settings for My Trips per customer, group, team and cluster.
-- A customer is the last 10 digits of the phone number on their bookings. These tables only steer
-- what My Trips shows. Bookings, payments, seats and coupons never read them.

CREATE TABLE IF NOT EXISTS public.customer_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 60),
  level TEXT NOT NULL CHECK (level IN ('cluster', 'team', 'group')),
  -- RESTRICT: deleting a level must never quietly lift the settings of the people inside it.
  parent_id UUID NULL REFERENCES public.customer_groups(id) ON DELETE RESTRICT,
  -- NULL = not set here, use the level above.
  access BOOLEAN NULL,
  show_closed BOOLEAN NULL,
  change_requests BOOLEAN NULL,
  message TEXT NOT NULL DEFAULT '' CHECK (char_length(message) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS customer_groups_name_idx ON public.customer_groups (lower(btrim(name)));
CREATE INDEX IF NOT EXISTS customer_groups_parent_idx ON public.customer_groups (parent_id);

CREATE TABLE IF NOT EXISTS public.customer_profiles (
  customer_key TEXT PRIMARY KEY CHECK (customer_key ~ '^[0-9]{8,10}$'),
  group_id UUID NULL REFERENCES public.customer_groups(id) ON DELETE RESTRICT,
  access BOOLEAN NULL,
  show_closed BOOLEAN NULL,
  change_requests BOOLEAN NULL,
  message TEXT NOT NULL DEFAULT '' CHECK (char_length(message) <= 300),
  staff_note TEXT NOT NULL DEFAULT '' CHECK (char_length(staff_note) <= 1000),
  -- Devices signed in before this moment must sign in again.
  signed_out_at TIMESTAMPTZ NULL,
  last_seen_at TIMESTAMPTZ NULL,
  sign_in_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_profiles_group_idx ON public.customer_profiles (group_id);

ALTER TABLE public.customer_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_groups, public.customer_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.customer_groups, public.customer_profiles TO service_role;

-- Every booking in the shape My Trips and Admin → Customers both use. One JSON value, so the
-- API's 1,000-row limit can never hide customers.
CREATE OR REPLACE FUNCTION public.admin_customer_bookings()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC), '[]'::jsonb) FROM public.customer_booking_rows r;
$$;

-- My Trips was opened. At most one write per customer every 5 minutes, unless they just signed in.
CREATE OR REPLACE FUNCTION public.customer_account_seen(p_keys TEXT[], p_signed_in BOOLEAN)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.customer_profiles AS c (customer_key, last_seen_at, sign_in_count)
  SELECT DISTINCT k, now(), CASE WHEN p_signed_in THEN 1 ELSE 0 END
  FROM unnest(p_keys) AS k
  WHERE k ~ '^[0-9]{8,10}$'
  ON CONFLICT (customer_key) DO UPDATE
    SET last_seen_at = now(), sign_in_count = c.sign_in_count + EXCLUDED.sign_in_count
    WHERE p_signed_in OR c.last_seen_at IS NULL OR c.last_seen_at < now() - interval '5 minutes';
$$;

CREATE OR REPLACE FUNCTION public.customer_level_rank(p_level TEXT)
RETURNS INTEGER LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p_level WHEN 'cluster' THEN 3 WHEN 'team' THEN 2 WHEN 'group' THEN 1 ELSE 0 END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_customer_group(
  p_id UUID, p_name TEXT, p_level TEXT, p_parent UUID, p_access BOOLEAN, p_show_closed BOOLEAN,
  p_change_requests BOOLEAN, p_message TEXT, p_actor UUID, p_role TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID := p_id;
  v_before JSONB;
  v_parent_level TEXT;
BEGIN
  IF p_role IS NULL OR p_role NOT IN ('owner', 'ops') THEN RAISE EXCEPTION 'Only the owner or operations staff can change customers.'; END IF;
  -- One change to the structure at a time, so two saves can never build a loop.
  PERFORM pg_advisory_xact_lock(hashtext('customer_groups'));
  IF p_parent IS NOT NULL THEN
    SELECT level INTO v_parent_level FROM public.customer_groups WHERE id = p_parent;
    IF v_parent_level IS NULL THEN RAISE EXCEPTION 'That parent no longer exists.'; END IF;
    IF customer_level_rank(v_parent_level) <= customer_level_rank(p_level) THEN
      RAISE EXCEPTION 'A group goes inside a team or cluster, and a team inside a cluster.';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM public.customer_groups WHERE lower(btrim(name)) = lower(btrim(p_name)) AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'That name is already used.';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.customer_groups (name, level, parent_id, access, show_closed, change_requests, message)
    VALUES (btrim(p_name), p_level, p_parent, p_access, p_show_closed, p_change_requests, btrim(COALESCE(p_message, '')))
    RETURNING id INTO v_id;
  ELSE
    SELECT to_jsonb(g) INTO v_before FROM public.customer_groups g WHERE id = p_id FOR UPDATE;
    IF v_before IS NULL THEN RAISE EXCEPTION 'This group no longer exists.'; END IF;
    IF EXISTS (SELECT 1 FROM public.customer_groups c WHERE c.parent_id = p_id AND customer_level_rank(c.level) >= customer_level_rank(p_level)) THEN
      RAISE EXCEPTION 'Move the teams or groups inside it first, then change its level.';
    END IF;
    UPDATE public.customer_groups SET name = btrim(p_name), level = p_level, parent_id = p_parent, access = p_access,
      show_closed = p_show_closed, change_requests = p_change_requests, message = btrim(COALESCE(p_message, '')), updated_at = now()
    WHERE id = p_id;
  END IF;
  INSERT INTO public.audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, reason, before_state, after_state)
  SELECT p_actor, p_role, 'customer_group_saved', 'customer_group', v_id::text, g.name, v_before, to_jsonb(g)
  FROM public.customer_groups g WHERE g.id = v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_customer_group(p_id UUID, p_actor UUID, p_role TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before JSONB;
BEGIN
  IF p_role IS NULL OR p_role NOT IN ('owner', 'ops') THEN RAISE EXCEPTION 'Only the owner or operations staff can change customers.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('customer_groups'));
  SELECT to_jsonb(g) INTO v_before FROM public.customer_groups g WHERE id = p_id FOR UPDATE;
  IF v_before IS NULL THEN RAISE EXCEPTION 'This group no longer exists.'; END IF;
  IF EXISTS (SELECT 1 FROM public.customer_groups WHERE parent_id = p_id) OR EXISTS (SELECT 1 FROM public.customer_profiles WHERE group_id = p_id) THEN
    RAISE EXCEPTION 'Move its customers, teams and groups out first. Then it can be deleted.';
  END IF;
  DELETE FROM public.customer_groups WHERE id = p_id;
  INSERT INTO public.audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, reason, before_state)
  VALUES (p_actor, p_role, 'customer_group_deleted', 'customer_group', p_id::text, v_before->>'name', v_before);
END;
$$;

-- One customer or many. Only the keys present in p_patch change; JSON null means "use the level above".
CREATE OR REPLACE FUNCTION public.admin_update_customers(p_keys TEXT[], p_patch JSONB, p_actor UUID, p_role TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key TEXT;
  v_before JSONB;
  v_done INTEGER := 0;
BEGIN
  IF p_role IS NULL OR p_role NOT IN ('owner', 'ops') THEN RAISE EXCEPTION 'Only the owner or operations staff can change customers.'; END IF;
  IF COALESCE(cardinality(p_keys), 0) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Choose 1 to 500 customers.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('customer_groups'));
  IF p_patch->>'groupId' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.customer_groups WHERE id = (p_patch->>'groupId')::uuid) THEN
    RAISE EXCEPTION 'This group no longer exists.';
  END IF;
  FOR v_key IN SELECT DISTINCT k FROM unnest(p_keys) AS k ORDER BY k LOOP
    IF NOT EXISTS (SELECT 1 FROM public.bookings b WHERE right(regexp_replace(b.customer_phone, '[^0-9]', '', 'g'), 10) = v_key) THEN
      RAISE EXCEPTION 'That customer has no booking.';
    END IF;
    INSERT INTO public.customer_profiles (customer_key) VALUES (v_key) ON CONFLICT (customer_key) DO NOTHING;
    SELECT to_jsonb(c) INTO v_before FROM public.customer_profiles c WHERE customer_key = v_key FOR UPDATE;
    UPDATE public.customer_profiles SET
      group_id = CASE WHEN p_patch ? 'groupId' THEN (p_patch->>'groupId')::uuid ELSE group_id END,
      access = CASE WHEN p_patch ? 'access' THEN (p_patch->>'access')::boolean ELSE access END,
      show_closed = CASE WHEN p_patch ? 'showClosed' THEN (p_patch->>'showClosed')::boolean ELSE show_closed END,
      change_requests = CASE WHEN p_patch ? 'changeRequests' THEN (p_patch->>'changeRequests')::boolean ELSE change_requests END,
      message = CASE WHEN p_patch ? 'message' THEN btrim(COALESCE(p_patch->>'message', '')) ELSE message END,
      staff_note = CASE WHEN p_patch ? 'staffNote' THEN btrim(COALESCE(p_patch->>'staffNote', '')) ELSE staff_note END,
      signed_out_at = CASE WHEN p_patch->>'signOut' = 'true' THEN now() ELSE signed_out_at END,
      updated_at = now()
    WHERE customer_key = v_key;
    INSERT INTO public.audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, before_state, after_state)
    SELECT p_actor, p_role, CASE WHEN p_patch->>'signOut' = 'true' THEN 'customer_signed_out' ELSE 'customer_updated' END,
      'customer', v_key, v_before, to_jsonb(c)
    FROM public.customer_profiles c WHERE c.customer_key = v_key;
    v_done := v_done + 1;
  END LOOP;
  RETURN v_done;
END;
$$;

REVOKE ALL ON FUNCTION public.customer_level_rank(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_customer_bookings() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_account_seen(TEXT[], BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_save_customer_group(UUID, TEXT, TEXT, UUID, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_delete_customer_group(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_update_customers(TEXT[], JSONB, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customer_bookings() TO service_role;
GRANT EXECUTE ON FUNCTION public.customer_account_seen(TEXT[], BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_save_customer_group(UUID, TEXT, TEXT, UUID, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_customer_group(UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_customers(TEXT[], JSONB, UUID, TEXT) TO service_role;
