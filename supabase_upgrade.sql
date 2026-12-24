-- Shine District Auto Centre | SmartWash Cloud
-- Optional / Recommended Supabase Schema & RLS Hardening Script
-- Review against your existing constraints/policies before executing in the Supabase SQL Editor.

-- 1. Allow 'cancelled' ticket status (handles both ENUM type like ticket_status and text CHECK constraint)
DO $$
DECLARE
  v_data_type text;
  v_udt_schema text;
  v_udt_name text;
BEGIN
  SELECT data_type, udt_schema, udt_name
  INTO v_data_type, v_udt_schema, v_udt_name
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'tickets' AND column_name = 'status';

  IF v_data_type = 'USER-DEFINED' THEN
    EXECUTE format('ALTER TYPE %I.%I ADD VALUE IF NOT EXISTS %L', v_udt_schema, v_udt_name, 'cancelled');
  ELSIF v_data_type IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tickets_status_check') THEN
      ALTER TABLE public.tickets DROP CONSTRAINT tickets_status_check;
    END IF;
    EXECUTE 'ALTER TABLE public.tickets ADD CONSTRAINT tickets_status_check CHECK (status IN (''waiting'', ''washing'', ''completed'', ''closed'', ''cancelled''))';
  END IF;
END $$;

-- 2. Allow 'voided' payment status (handles both ENUM type and text CHECK constraint)
DO $$
DECLARE
  v_data_type text;
  v_udt_schema text;
  v_udt_name text;
BEGIN
  SELECT data_type, udt_schema, udt_name
  INTO v_data_type, v_udt_schema, v_udt_name
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'status';

  IF v_data_type = 'USER-DEFINED' THEN
    EXECUTE format('ALTER TYPE %I.%I ADD VALUE IF NOT EXISTS %L', v_udt_schema, v_udt_name, 'voided');
  ELSIF v_data_type IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_status_check') THEN
      ALTER TABLE public.payments DROP CONSTRAINT payments_status_check;
    END IF;
    EXECUTE 'ALTER TABLE public.payments ADD CONSTRAINT payments_status_check CHECK (status IN (''recorded'', ''voided''))';
  END IF;
END $$;

-- 2b. Add per-user custom permissions JSONB column to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS permissions jsonb;

-- 3. Helper functions to check current authenticated staff role, active flag, and custom permissions
CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role::text FROM public.profiles WHERE id = auth.uid() AND active = true;
$$;

CREATE OR REPLACE FUNCTION public.staff_has_perm(perm_key text, fallback_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND active = true
      AND COALESCE(
        (permissions ->> perm_key)::boolean,
        role::text = ANY(fallback_roles)
      ) = true
  );
$$;

-- 4. Recommended Row-Level Security (RLS) policies
-- Ensures client-side role restrictions (canAdmin / canFront / canPay) are enforced server-side.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Profiles: active staff can view directory; only administrators can update roles/active status
DROP POLICY IF EXISTS "staff_read_profiles" ON public.profiles;
CREATE POLICY "staff_read_profiles" ON public.profiles
  FOR SELECT USING (public.current_staff_role() IS NOT NULL OR id = auth.uid());

DROP POLICY IF EXISTS "admin_update_profiles" ON public.profiles;
CREATE POLICY "admin_update_profiles" ON public.profiles
  FOR UPDATE USING (public.staff_has_perm('page_staff', ARRAY['administrator']))
  WITH CHECK (public.staff_has_perm('page_staff', ARRAY['administrator']));

-- Services: active staff can read; users with page_services (default: administrator) can insert/update
DROP POLICY IF EXISTS "staff_read_services" ON public.services;
CREATE POLICY "staff_read_services" ON public.services
  FOR SELECT USING (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "admin_write_services" ON public.services;
CREATE POLICY "admin_write_services" ON public.services
  FOR ALL USING (public.staff_has_perm('page_services', ARRAY['administrator']))
  WITH CHECK (public.staff_has_perm('page_services', ARRAY['administrator']));

-- Customers & Vehicles: active staff can read; users with page_new or action_ticket_edit can insert/update
DROP POLICY IF EXISTS "staff_read_customers" ON public.customers;
CREATE POLICY "staff_read_customers" ON public.customers
  FOR SELECT USING (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "front_write_customers" ON public.customers;
CREATE POLICY "front_write_customers" ON public.customers
  FOR ALL USING (
    public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist'])
    OR public.staff_has_perm('action_ticket_edit', ARRAY['administrator', 'receptionist'])
  )
  WITH CHECK (
    public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist'])
    OR public.staff_has_perm('action_ticket_edit', ARRAY['administrator', 'receptionist'])
  );

DROP POLICY IF EXISTS "staff_read_vehicles" ON public.vehicles;
CREATE POLICY "staff_read_vehicles" ON public.vehicles
  FOR SELECT USING (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "front_write_vehicles" ON public.vehicles;
CREATE POLICY "front_write_vehicles" ON public.vehicles
  FOR ALL USING (
    public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist'])
    OR public.staff_has_perm('action_ticket_edit', ARRAY['administrator', 'receptionist'])
  )
  WITH CHECK (
    public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist'])
    OR public.staff_has_perm('action_ticket_edit', ARRAY['administrator', 'receptionist'])
  );

-- Tickets: active staff can read and update operational fields; users with page_new can insert/delete
DROP POLICY IF EXISTS "staff_read_tickets" ON public.tickets;
CREATE POLICY "staff_read_tickets" ON public.tickets
  FOR SELECT USING (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "front_insert_tickets" ON public.tickets;
CREATE POLICY "front_insert_tickets" ON public.tickets
  FOR INSERT WITH CHECK (public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist']));

DROP POLICY IF EXISTS "staff_update_tickets" ON public.tickets;
CREATE POLICY "staff_update_tickets" ON public.tickets
  FOR UPDATE USING (public.current_staff_role() IS NOT NULL)
  WITH CHECK (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "front_delete_tickets" ON public.tickets;
CREATE POLICY "front_delete_tickets" ON public.tickets
  FOR DELETE USING (public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist']));

-- Ticket Services: active staff can read; users with page_new or action_ticket_edit can insert/delete
DROP POLICY IF EXISTS "staff_read_ticket_services" ON public.ticket_services;
CREATE POLICY "staff_read_ticket_services" ON public.ticket_services
  FOR SELECT USING (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "front_write_ticket_services" ON public.ticket_services;
CREATE POLICY "front_write_ticket_services" ON public.ticket_services
  FOR ALL USING (
    public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist'])
    OR public.staff_has_perm('action_ticket_edit', ARRAY['administrator', 'receptionist'])
  )
  WITH CHECK (
    public.staff_has_perm('page_new', ARRAY['administrator', 'receptionist'])
    OR public.staff_has_perm('action_ticket_edit', ARRAY['administrator', 'receptionist'])
  );

-- Payments: active staff can read; users with action_payment_record can insert; only admins can void
DROP POLICY IF EXISTS "staff_read_payments" ON public.payments;
CREATE POLICY "staff_read_payments" ON public.payments
  FOR SELECT USING (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "cashier_insert_payments" ON public.payments;
CREATE POLICY "cashier_insert_payments" ON public.payments
  FOR INSERT WITH CHECK (public.staff_has_perm('action_payment_record', ARRAY['administrator', 'cashier']) AND amount_kes > 0);

DROP POLICY IF EXISTS "admin_update_payments" ON public.payments;
CREATE POLICY "admin_update_payments" ON public.payments
  FOR UPDATE USING (public.current_staff_role() = 'administrator')
  WITH CHECK (public.current_staff_role() = 'administrator');

-- Notifications: users can only read and mark read their own notifications
DROP POLICY IF EXISTS "own_read_notifications" ON public.notifications;
CREATE POLICY "own_read_notifications" ON public.notifications
  FOR SELECT USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS "own_update_notifications" ON public.notifications;
CREATE POLICY "own_update_notifications" ON public.notifications
  FOR UPDATE USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

-- 5. ANPR Camera Events table (hardware-agnostic gate detections)
CREATE TABLE IF NOT EXISTS public.anpr_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plate_number text NOT NULL,
  confidence numeric(5,2) NOT NULL DEFAULT 100,
  camera_name text NOT NULL DEFAULT 'Entry Gate 1',
  direction text NOT NULL DEFAULT 'entry' CHECK (direction IN ('entry', 'exit')),
  image_url text,
  raw_payload jsonb,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'claimed', 'ignored')),
  ticket_id uuid REFERENCES public.tickets(id) ON DELETE SET NULL,
  detected_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_anpr_events_status_detected
  ON public.anpr_events (status, detected_at DESC);

ALTER TABLE public.anpr_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_read_anpr_events" ON public.anpr_events;
CREATE POLICY "staff_read_anpr_events" ON public.anpr_events
  FOR SELECT USING (public.current_staff_role() IS NOT NULL);

DROP POLICY IF EXISTS "front_update_anpr_events" ON public.anpr_events;
CREATE POLICY "front_update_anpr_events" ON public.anpr_events
  FOR UPDATE USING (public.current_staff_role() IN ('administrator', 'receptionist'))
  WITH CHECK (public.current_staff_role() IN ('administrator', 'receptionist'));

DROP POLICY IF EXISTS "front_insert_anpr_events" ON public.anpr_events;
CREATE POLICY "front_insert_anpr_events" ON public.anpr_events
  FOR INSERT WITH CHECK (public.current_staff_role() IN ('administrator', 'receptionist'));

-- Enable Supabase Realtime for live ANPR gate streaming
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'anpr_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.anpr_events;
  END IF;
EXCEPTION WHEN undefined_object THEN
  RAISE NOTICE 'supabase_realtime publication not found; enable Realtime on anpr_events in Dashboard.';
END $$;

-- 6. Staff Email Sync + Admin Edit User & Reset Password RPCs
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text;

-- Backfill existing profile emails from auth.users
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE u.id = p.id
  AND (p.email IS NULL OR p.email = '');

-- Auto-populate profiles.email on insert if omitted (e.g. by admin_create_staff)
CREATE OR REPLACE FUNCTION public.sync_profile_email_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email IS NULL OR btrim(NEW.email) = '' THEN
    SELECT email INTO NEW.email FROM auth.users WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_email ON public.profiles;
CREATE TRIGGER trg_sync_profile_email
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_email_on_insert();

-- Admin RPC: edit user full_name, login email, role, and active status
CREATE OR REPLACE FUNCTION public.admin_update_staff(
  p_user_id uuid,
  p_full_name text,
  p_email text DEFAULT NULL,
  p_role text DEFAULT NULL,
  p_active boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_clean_email text;
  v_target_role text;
  v_target_active boolean;
  v_role_type_data text;
  v_role_udt_schema text;
  v_role_udt_name text;
BEGIN
  IF NOT public.staff_has_perm('page_staff', ARRAY['administrator']) THEN
    RAISE EXCEPTION 'Administrator or staff-management permission required.';
  END IF;

  IF btrim(COALESCE(p_full_name, '')) = '' THEN
    RAISE EXCEPTION 'Full name cannot be empty.';
  END IF;

  SELECT role::text, active INTO v_target_role, v_target_active
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff profile not found.';
  END IF;

  IF p_role IS NOT NULL AND p_role NOT IN ('attendant', 'receptionist', 'cashier', 'administrator') THEN
    RAISE EXCEPTION 'Invalid staff role: %', p_role;
  END IF;

  IF p_user_id = auth.uid() THEN
    IF p_role IS NOT NULL AND p_role <> v_target_role THEN
      RAISE EXCEPTION 'You cannot change your own role.';
    END IF;
    IF p_active IS NOT NULL AND p_active = false THEN
      RAISE EXCEPTION 'You cannot deactivate your own account.';
    END IF;
  END IF;

  v_clean_email := NULLIF(lower(btrim(COALESCE(p_email, ''))), '');

  IF v_clean_email IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_clean_email AND id <> p_user_id) THEN
      RAISE EXCEPTION 'Another user already uses email %.', v_clean_email;
    END IF;

    UPDATE auth.users
    SET email = v_clean_email,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = p_user_id;

    UPDATE auth.identities
    SET identity_data = jsonb_set(COALESCE(identity_data, '{}'::jsonb), '{email}', to_jsonb(v_clean_email)),
        updated_at = now()
    WHERE user_id = p_user_id AND provider = 'email';
  END IF;

  SELECT data_type, udt_schema, udt_name
  INTO v_role_type_data, v_role_udt_schema, v_role_udt_name
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role';

  IF v_role_type_data = 'USER-DEFINED' THEN
    EXECUTE format(
      'UPDATE public.profiles
       SET full_name = $1,
           email = COALESCE($2, email),
           role = COALESCE($3::%I.%I, role),
           active = COALESCE($4, active)
       WHERE id = $5',
      v_role_udt_schema,
      v_role_udt_name
    )
    USING btrim(p_full_name), v_clean_email, p_role, p_active, p_user_id;
  ELSE
    UPDATE public.profiles
    SET full_name = btrim(p_full_name),
        email = COALESCE(v_clean_email, email),
        role = COALESCE(p_role, role),
        active = COALESCE(p_active, active)
    WHERE id = p_user_id;
  END IF;
END;
$$;

-- Admin RPC: reset a staff user's password directly
CREATE OR REPLACE FUNCTION public.admin_reset_staff_password(
  p_user_id uuid,
  p_new_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
BEGIN
  IF NOT public.staff_has_perm('page_staff', ARRAY['administrator']) THEN
    RAISE EXCEPTION 'Administrator or staff-management permission required.';
  END IF;

  IF length(COALESCE(p_new_password, '')) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters.';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User account not found in auth.users.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_staff(uuid, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_staff(uuid, text, text, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_reset_staff_password(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_reset_staff_password(uuid, text) TO authenticated;
