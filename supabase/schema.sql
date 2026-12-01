-- ============================================================================
-- Salon Ima & Bridal — Production PostgreSQL / Supabase Schema + Atomic RPCs
-- Timezone standard: Asia/Colombo (Sri Lanka)
-- Currency: LKR
-- Run this entire script once in your Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Admins (owner accounts)
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- 2. Service Categories
CREATE TABLE IF NOT EXISTS public.service_categories (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_bridal BOOLEAN NOT NULL DEFAULT FALSE
);

-- 3. Services
CREATE TABLE IF NOT EXISTS public.services (
  id SERIAL PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES public.service_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  price_lkr INTEGER,
  is_consultation BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  email TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mobile)
);

-- 5. Appointments
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_ref TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_mobile TEXT NOT NULL,
  customer_whatsapp TEXT NOT NULL,
  customer_email TEXT,
  appointment_date DATE NOT NULL,
  start_time TEXT NOT NULL, -- HH:MM (24h Asia/Colombo)
  end_time TEXT NOT NULL,   -- HH:MM (24h Asia/Colombo)
  start_minutes INTEGER NOT NULL,
  end_minutes INTEGER NOT NULL,
  total_duration_minutes INTEGER NOT NULL CHECK (total_duration_minutes > 0),
  total_estimated_lkr INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'completed', 'expired')),
  customer_notes TEXT NOT NULL DEFAULT '',
  internal_note TEXT NOT NULL DEFAULT '',
  hold_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_date_status
  ON public.appointments (appointment_date, status);

-- 6. Appointment Services (price & duration snapshots)
CREATE TABLE IF NOT EXISTS public.appointment_services (
  id SERIAL PRIMARY KEY,
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  service_id INTEGER REFERENCES public.services(id) ON DELETE SET NULL,
  service_name_snapshot TEXT NOT NULL,
  price_lkr_snapshot INTEGER,
  duration_minutes_snapshot INTEGER NOT NULL,
  is_consultation_snapshot BOOLEAN NOT NULL DEFAULT FALSE
);

-- 7. Bridal Consultations (separate consultation-request workflow)
CREATE TABLE IF NOT EXISTS public.bridal_consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_ref TEXT NOT NULL UNIQUE,
  bridal_service_type TEXT NOT NULL,
  wedding_date DATE NOT NULL,
  event_location TEXT NOT NULL,
  preferred_consultation_date DATE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_mobile TEXT NOT NULL,
  customer_whatsapp TEXT NOT NULL,
  customer_email TEXT,
  notes TEXT NOT NULL DEFAULT '',
  internal_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'contacted', 'confirmed', 'declined', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Business Hours
CREATE TABLE IF NOT EXISTS public.business_hours (
  id SERIAL PRIMARY KEY,
  day_of_week INTEGER NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6),
  day_name TEXT NOT NULL,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  open_time TEXT NOT NULL DEFAULT '09:00',
  close_time TEXT NOT NULL DEFAULT '18:00',
  break_start TEXT,
  break_end TEXT
);

-- 9. Blocked Dates
CREATE TABLE IF NOT EXISTS public.blocked_dates (
  id SERIAL PRIMARY KEY,
  blocked_date DATE NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT 'Salon Closed / Holiday',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Blocked Slots
CREATE TABLE IF NOT EXISTS public.blocked_slots (
  id SERIAL PRIMARY KEY,
  slot_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Owner Unavailable',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Gallery Images
CREATE TABLE IF NOT EXISTS public.gallery_images (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  image_url TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Testimonials
CREATE TABLE IF NOT EXISTS public.testimonials (
  id SERIAL PRIMARY KEY,
  customer_name TEXT NOT NULL,
  service_tag TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  quote TEXT NOT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Special Offers
CREATE TABLE IF NOT EXISTS public.special_offers (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  original_price_lkr INTEGER,
  offer_price_lkr INTEGER,
  badge_text TEXT NOT NULL DEFAULT 'Special Offer',
  benefits_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT,
  valid_until DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Salon Settings
CREATE TABLE IF NOT EXISTS public.salon_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bridal_consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salon_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read categories" ON public.service_categories;
CREATE POLICY "Public read categories" ON public.service_categories FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read services" ON public.services;
CREATE POLICY "Public read services" ON public.services FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read hours" ON public.business_hours;
CREATE POLICY "Public read hours" ON public.business_hours FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read blocked_dates" ON public.blocked_dates;
CREATE POLICY "Public read blocked_dates" ON public.blocked_dates FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read blocked_slots" ON public.blocked_slots;
CREATE POLICY "Public read blocked_slots" ON public.blocked_slots FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read gallery" ON public.gallery_images;
CREATE POLICY "Public read gallery" ON public.gallery_images FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read testimonials" ON public.testimonials;
CREATE POLICY "Public read testimonials" ON public.testimonials FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read offers" ON public.special_offers;
CREATE POLICY "Public read offers" ON public.special_offers FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "Public read settings" ON public.salon_settings;
CREATE POLICY "Public read settings" ON public.salon_settings FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION public.is_salon_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins WHERE auth_user_id = auth.uid()
  );
$$;

DROP POLICY IF EXISTS "Admin full appointments" ON public.appointments;
CREATE POLICY "Admin full appointments" ON public.appointments
  FOR ALL USING (public.is_salon_admin()) WITH CHECK (public.is_salon_admin());

DROP POLICY IF EXISTS "Admin full appointment_services" ON public.appointment_services;
CREATE POLICY "Admin full appointment_services" ON public.appointment_services
  FOR ALL USING (public.is_salon_admin()) WITH CHECK (public.is_salon_admin());

DROP POLICY IF EXISTS "Admin full customers" ON public.customers;
CREATE POLICY "Admin full customers" ON public.customers
  FOR ALL USING (public.is_salon_admin()) WITH CHECK (public.is_salon_admin());

DROP POLICY IF EXISTS "Admin full consultations" ON public.bridal_consultations;
CREATE POLICY "Admin full consultations" ON public.bridal_consultations
  FOR ALL USING (public.is_salon_admin()) WITH CHECK (public.is_salon_admin());

-- ============================================================================
-- Helper & Concurrency-Safe Booking RPC Functions (Asia/Colombo)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.hhmm_to_minutes(p_hhmm TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_parts TEXT[];
  v_h INTEGER;
  v_m INTEGER;
BEGIN
  IF p_hhmm IS NULL OR p_hhmm !~ '^\d{2}:\d{2}$' THEN
    RAISE EXCEPTION 'Invalid time format: %', p_hhmm;
  END IF;
  v_parts := string_to_array(p_hhmm, ':');
  v_h := v_parts[1]::INTEGER;
  v_m := v_parts[2]::INTEGER;
  IF v_h < 0 OR v_h > 23 OR v_m < 0 OR v_m > 59 THEN
    RAISE EXCEPTION 'Time out of range: %', p_hhmm;
  END IF;
  RETURN v_h * 60 + v_m;
END;
$$;

CREATE OR REPLACE FUNCTION public.minutes_to_hhmm(p_minutes INTEGER)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT lpad((p_minutes / 60)::text, 2, '0') || ':' || lpad((p_minutes % 60)::text, 2, '0');
$$;

CREATE OR REPLACE FUNCTION public.expire_stale_pending_bookings()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE public.appointments
  SET status = 'expired',
      updated_at = NOW()
  WHERE status = 'pending'
    AND hold_expires_at IS NOT NULL
    AND hold_expires_at <= NOW();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_occupied_slots_for_date(p_date DATE)
RETURNS TABLE (
  id UUID,
  start_minutes INTEGER,
  end_minutes INTEGER,
  status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.expire_stale_pending_bookings();
  RETURN QUERY
  SELECT a.id, a.start_minutes, a.end_minutes, a.status
  FROM public.appointments a
  WHERE a.appointment_date = p_date
    AND a.status IN ('pending', 'confirmed');
END;
$$;

CREATE OR REPLACE FUNCTION public.create_atomic_booking(
  p_service_ids INTEGER[],
  p_appointment_date DATE,
  p_start_time TEXT,
  p_customer_name TEXT,
  p_customer_mobile TEXT,
  p_customer_whatsapp TEXT,
  p_customer_email TEXT DEFAULT NULL,
  p_customer_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_colombo_now TIMESTAMP := timezone('Asia/Colombo', NOW());
  v_colombo_today DATE := v_colombo_now::DATE;
  v_colombo_minutes INTEGER := EXTRACT(HOUR FROM v_colombo_now)::INTEGER * 60 + EXTRACT(MINUTE FROM v_colombo_now)::INTEGER;
  v_start_minutes INTEGER;
  v_end_minutes INTEGER;
  v_end_time TEXT;
  v_total_duration INTEGER := 0;
  v_total_price INTEGER := 0;
  v_service_count INTEGER := 0;
  v_hours RECORD;
  v_blocked_reason TEXT;
  v_open_minutes INTEGER;
  v_close_minutes INTEGER;
  v_break_start INTEGER;
  v_break_end INTEGER;
  v_interval_minutes INTEGER := 30;
  v_hold_minutes INTEGER := 30;
  v_conflict_ref TEXT;
  v_customer_id UUID;
  v_booking_ref TEXT;
  v_appointment_id UUID;
  v_name TEXT := trim(COALESCE(p_customer_name, ''));
  v_mobile TEXT := trim(COALESCE(p_customer_mobile, ''));
  v_whatsapp TEXT := trim(COALESCE(p_customer_whatsapp, ''));
  v_email TEXT := NULLIF(trim(COALESCE(p_customer_email, '')), '');
  v_notes TEXT := trim(COALESCE(p_customer_notes, ''));
  v_svc RECORD;
  v_result_appt JSONB;
  v_result_svcs JSONB;
BEGIN
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'VALIDATION:Please enter your full name.';
  END IF;
  IF length(regexp_replace(v_mobile, '\D', '', 'g')) < 9 THEN
    RAISE EXCEPTION 'VALIDATION:Please enter a valid mobile number.';
  END IF;
  IF length(regexp_replace(v_whatsapp, '\D', '', 'g')) < 9 THEN
    RAISE EXCEPTION 'VALIDATION:Please enter a valid WhatsApp number.';
  END IF;
  IF p_service_ids IS NULL OR array_length(p_service_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'VALIDATION:Please select at least one service.';
  END IF;

  BEGIN
    v_start_minutes := public.hhmm_to_minutes(trim(p_start_time));
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'VALIDATION:Please select a valid start time.';
  END;

  -- Serialize concurrent bookings on the same date
  PERFORM pg_advisory_xact_lock(hashtext('salon_ima_booking:' || p_appointment_date::text));

  PERFORM public.expire_stale_pending_bookings();

  IF p_appointment_date < v_colombo_today THEN
    RAISE EXCEPTION 'CONFLICT:Past dates cannot be booked.';
  END IF;

  SELECT reason INTO v_blocked_reason
  FROM public.blocked_dates
  WHERE blocked_date = p_appointment_date
  LIMIT 1;

  IF v_blocked_reason IS NOT NULL THEN
    RAISE EXCEPTION 'CONFLICT:%', COALESCE(v_blocked_reason, 'Salon is closed on this date.');
  END IF;

  SELECT * INTO v_hours
  FROM public.business_hours
  WHERE day_of_week = EXTRACT(DOW FROM p_appointment_date)::INTEGER;

  IF NOT FOUND OR NOT v_hours.is_open THEN
    RAISE EXCEPTION 'CONFLICT:Salon is closed on this day of the week.';
  END IF;

  SELECT COALESCE(NULLIF(value, '')::INTEGER, 30) INTO v_interval_minutes
  FROM public.salon_settings WHERE key = 'slot_interval_minutes';
  v_interval_minutes := GREATEST(15, COALESCE(v_interval_minutes, 30));

  SELECT COALESCE(NULLIF(value, '')::INTEGER, 30) INTO v_hold_minutes
  FROM public.salon_settings WHERE key = 'pending_hold_minutes';
  v_hold_minutes := GREATEST(5, COALESCE(v_hold_minutes, 30));

  -- Validate selected services
  FOR v_svc IN
    SELECT s.*, c.is_bridal
    FROM public.services s
    JOIN public.service_categories c ON c.id = s.category_id
    WHERE s.id = ANY(p_service_ids)
  LOOP
    v_service_count := v_service_count + 1;
    IF NOT v_svc.is_available THEN
      RAISE EXCEPTION 'VALIDATION:"%" is currently unavailable. Please choose another service.', v_svc.name;
    END IF;
    IF v_svc.is_bridal OR v_svc.is_consultation THEN
      RAISE EXCEPTION 'VALIDATION:"%" requires a Bridal Consultation Request instead of instant slot booking.', v_svc.name;
    END IF;
    v_total_duration := v_total_duration + v_svc.duration_minutes;
    v_total_price := v_total_price + COALESCE(v_svc.price_lkr, 0);
  END LOOP;

  IF v_service_count = 0 THEN
    RAISE EXCEPTION 'VALIDATION:One or more selected services could not be found.';
  END IF;

  v_open_minutes := public.hhmm_to_minutes(v_hours.open_time);
  v_close_minutes := public.hhmm_to_minutes(v_hours.close_time);
  v_end_minutes := v_start_minutes + v_total_duration;
  v_end_time := public.minutes_to_hhmm(v_end_minutes);

  IF v_start_minutes < v_open_minutes
     OR v_end_minutes > v_close_minutes
     OR ((v_start_minutes - v_open_minutes) % v_interval_minutes) <> 0 THEN
    RAISE EXCEPTION 'CONFLICT:Selected time slot does not leave sufficient time before closing.';
  END IF;

  IF p_appointment_date = v_colombo_today AND v_start_minutes < (v_colombo_minutes + 15) THEN
    RAISE EXCEPTION 'CONFLICT:Time has already passed.';
  END IF;

  IF v_hours.break_start IS NOT NULL AND v_hours.break_end IS NOT NULL THEN
    v_break_start := public.hhmm_to_minutes(v_hours.break_start);
    v_break_end := public.hhmm_to_minutes(v_hours.break_end);
    IF v_start_minutes < v_break_end AND v_end_minutes > v_break_start THEN
      RAISE EXCEPTION 'CONFLICT:Selected slot overlaps with salon break time.';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.blocked_slots bs
    WHERE bs.slot_date = p_appointment_date
      AND v_start_minutes < public.hhmm_to_minutes(bs.end_time)
      AND v_end_minutes > public.hhmm_to_minutes(bs.start_time)
  ) THEN
    RAISE EXCEPTION 'CONFLICT:This time period is blocked by the salon.';
  END IF;

  SELECT booking_ref INTO v_conflict_ref
  FROM public.appointments
  WHERE appointment_date = p_appointment_date
    AND status IN ('pending', 'confirmed')
    AND start_minutes < v_end_minutes
    AND end_minutes > v_start_minutes
  LIMIT 1;

  IF v_conflict_ref IS NOT NULL THEN
    RAISE EXCEPTION 'CONFLICT:This time slot is no longer available for the selected duration. Please pick another time.';
  END IF;

  -- Upsert customer
  INSERT INTO public.customers (full_name, mobile, whatsapp, email)
  VALUES (v_name, v_mobile, v_whatsapp, v_email)
  ON CONFLICT (mobile) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    whatsapp = EXCLUDED.whatsapp,
    email = COALESCE(EXCLUDED.email, public.customers.email),
    updated_at = NOW()
  RETURNING id INTO v_customer_id;

  v_booking_ref := 'IMA-' || to_char(p_appointment_date, 'YYYYMMDD') || '-' || upper(substr(encode(gen_random_bytes(2), 'hex'), 1, 4));

  INSERT INTO public.appointments (
    booking_ref, customer_id, customer_name, customer_mobile,
    customer_whatsapp, customer_email, appointment_date,
    start_time, end_time, start_minutes, end_minutes,
    total_duration_minutes, total_estimated_lkr, status,
    customer_notes, hold_expires_at
  ) VALUES (
    v_booking_ref, v_customer_id, v_name, v_mobile,
    v_whatsapp, v_email, p_appointment_date,
    public.minutes_to_hhmm(v_start_minutes), v_end_time, v_start_minutes, v_end_minutes,
    v_total_duration, v_total_price, 'pending',
    v_notes, NOW() + make_interval(mins => v_hold_minutes)
  )
  RETURNING id INTO v_appointment_id;

  INSERT INTO public.appointment_services (
    appointment_id, service_id, service_name_snapshot,
    price_lkr_snapshot, duration_minutes_snapshot, is_consultation_snapshot
  )
  SELECT
    v_appointment_id, s.id, s.name, s.price_lkr, s.duration_minutes, s.is_consultation
  FROM public.services s
  WHERE s.id = ANY(p_service_ids);

  SELECT to_jsonb(a.*) - 'internal_note' INTO v_result_appt
  FROM public.appointments a WHERE a.id = v_appointment_id;

  SELECT COALESCE(jsonb_agg(to_jsonb(aps.*) ORDER BY aps.id ASC), '[]'::jsonb)
  INTO v_result_svcs
  FROM public.appointment_services aps
  WHERE aps.appointment_id = v_appointment_id;

  RETURN v_result_appt || jsonb_build_object('services', v_result_svcs);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_bridal_consultation(
  p_bridal_service_type TEXT,
  p_wedding_date DATE,
  p_event_location TEXT,
  p_preferred_consultation_date DATE,
  p_customer_name TEXT,
  p_customer_mobile TEXT,
  p_customer_whatsapp TEXT,
  p_customer_email TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT := trim(COALESCE(p_customer_name, ''));
  v_mobile TEXT := trim(COALESCE(p_customer_mobile, ''));
  v_whatsapp TEXT := trim(COALESCE(p_customer_whatsapp, ''));
  v_type TEXT := trim(COALESCE(p_bridal_service_type, ''));
  v_location TEXT := trim(COALESCE(p_event_location, ''));
  v_ref TEXT;
  v_id UUID;
  v_row JSONB;
BEGIN
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'VALIDATION:Please enter your full name.';
  END IF;
  IF v_type = '' THEN
    RAISE EXCEPTION 'VALIDATION:Please choose a bridal service type.';
  END IF;
  IF length(v_location) < 2 THEN
    RAISE EXCEPTION 'VALIDATION:Please enter your event location.';
  END IF;
  IF length(regexp_replace(v_mobile, '\D', '', 'g')) < 9 OR length(regexp_replace(v_whatsapp, '\D', '', 'g')) < 9 THEN
    RAISE EXCEPTION 'VALIDATION:Please provide valid mobile and WhatsApp numbers.';
  END IF;

  v_ref := 'BRD-' || to_char(p_wedding_date, 'YYYYMMDD') || '-' || upper(substr(encode(gen_random_bytes(2), 'hex'), 1, 4));

  INSERT INTO public.bridal_consultations (
    consultation_ref, bridal_service_type, wedding_date, event_location,
    preferred_consultation_date, customer_name, customer_mobile,
    customer_whatsapp, customer_email, notes, status
  ) VALUES (
    v_ref, v_type, p_wedding_date, v_location,
    p_preferred_consultation_date, v_name, v_mobile,
    v_whatsapp, NULLIF(trim(COALESCE(p_customer_email, '')), ''), trim(COALESCE(p_notes, '')), 'pending'
  )
  RETURNING id INTO v_id;

  SELECT to_jsonb(bc.*) - 'internal_note' INTO v_row
  FROM public.bridal_consultations bc WHERE bc.id = v_id;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.lookup_customer_booking(
  p_ref TEXT,
  p_mobile_digits TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_appt RECORD;
  v_stored_digits TEXT;
  v_svcs JSONB;
BEGIN
  PERFORM public.expire_stale_pending_bookings();

  SELECT * INTO v_appt
  FROM public.appointments
  WHERE UPPER(booking_ref) = UPPER(trim(p_ref))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_stored_digits := regexp_replace(v_appt.customer_mobile, '\D', '', 'g');
  IF right(v_stored_digits, 9) <> right(p_mobile_digits, 9) THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(aps.*) ORDER BY aps.id ASC), '[]'::jsonb)
  INTO v_svcs
  FROM public.appointment_services aps
  WHERE aps.appointment_id = v_appt.id;

  RETURN (to_jsonb(v_appt) - 'internal_note') || jsonb_build_object('services', v_svcs);
END;
$$;

-- ============================================================================
-- Seed Initial Catalog, Hours, Gallery, Reviews, Offers & Settings (Idempotent)
-- ============================================================================

DO $$
DECLARE
  v_hair_id INTEGER;
  v_bridal_id INTEGER;
  v_beauty_id INTEGER;
  v_makeup_id INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.service_categories) THEN
    INSERT INTO public.service_categories (slug, name, description, sort_order, is_bridal)
    VALUES ('hair', 'Hair Services', 'Nourishing treatments, precision colouring, and effortless styling tailored to your hair texture.', 1, FALSE)
    RETURNING id INTO v_hair_id;

    INSERT INTO public.service_categories (slug, name, description, sort_order, is_bridal)
    VALUES ('bridal', 'Bridal Services', 'Bespoke Kandyan, Tamil, and modern bridal dressing with private consultations and personalised trials.', 2, TRUE)
    RETURNING id INTO v_bridal_id;

    INSERT INTO public.service_categories (slug, name, description, sort_order, is_bridal)
    VALUES ('beauty', 'Beauty Services', 'Gentle facials, threading, waxing, and manicure & pedicure care for luminous everyday confidence.', 3, FALSE)
    RETURNING id INTO v_beauty_id;

    INSERT INTO public.service_categories (slug, name, description, sort_order, is_bridal)
    VALUES ('makeup', 'Makeup Services', 'Long-wear, camera-ready soft glam and editorial looks for parties, shoots, and special occasions.', 4, FALSE)
    RETURNING id INTO v_makeup_id;

    -- A. Hair services
    INSERT INTO public.services (category_id, name, description, duration_minutes, price_lkr, is_consultation, is_available, sort_order) VALUES
      (v_hair_id, 'Hair colouring', 'Vibrant global colour or root touch-up with shine protection.', 120, 8000, FALSE, TRUE, 1),
      (v_hair_id, 'Hair spa treatment', 'Deep nourishment spa ritual for stronger, healthier strands.', 120, 5000, FALSE, TRUE, 2),
      (v_hair_id, 'Conditioner treatment', 'Intensive keratin-rich conditioning for silky, smooth & shiny hair.', 120, 3500, FALSE, TRUE, 3),
      (v_hair_id, 'Oil treatment', 'Warm botanical scalp & root massage promoting thicker, longer hair.', 120, 3000, FALSE, TRUE, 4),
      (v_hair_id, 'Hair washing', 'Refreshing salon cleanse, scalp massage, and quick blow-dry finish.', 45, 1000, FALSE, TRUE, 5),
      (v_hair_id, 'Hair styling', 'Sculpted curls, sleek blowout, or elegant event updo.', 60, 2500, FALSE, TRUE, 6);

    -- B. Bridal services (Consultation-based)
    INSERT INTO public.services (category_id, name, description, duration_minutes, price_lkr, is_consultation, is_available, sort_order) VALUES
      (v_bridal_id, 'Bridal dressing', 'Complete modern bridal saree or gown dressing with veil & jewelry pinning.', 240, NULL, TRUE, TRUE, 1),
      (v_bridal_id, 'Bridal hair styling', 'Structured bridal updo or traditional jasmine-adorned styling.', 120, NULL, TRUE, TRUE, 2),
      (v_bridal_id, 'Bridal makeup', 'HD long-wear bridal makeup tailored to your skin undertone and lighting.', 120, NULL, TRUE, TRUE, 3),
      (v_bridal_id, 'Kandyan bridal dressing', 'Authentic Osariya draping with traditional Sri Lankan bridal craftsmanship.', 300, NULL, TRUE, TRUE, 4),
      (v_bridal_id, 'Tamil bridal dressing', 'Traditional Kanjeevaram bridal saree draping and floral hair setting.', 300, NULL, TRUE, TRUE, 5),
      (v_bridal_id, 'Homecoming dressing', 'Radiant homecoming styling and red-gold or pastel saree draping.', 240, NULL, TRUE, TRUE, 6),
      (v_bridal_id, 'Going away dressing', 'Refined, comfortable going-away outfit and sleek hair restyling.', 240, NULL, TRUE, TRUE, 7),
      (v_bridal_id, 'Engagement dressing', 'Soft romantic glam and modern outfit draping for your engagement day.', 180, NULL, TRUE, TRUE, 8);

    -- C. Beauty services
    INSERT INTO public.services (category_id, name, description, duration_minutes, price_lkr, is_consultation, is_available, sort_order) VALUES
      (v_beauty_id, 'Eyebrows threading', 'Clean, symmetrical arch shaping tailored to your brow bone.', 15, 500, FALSE, TRUE, 1),
      (v_beauty_id, 'Full face threading', 'Gentle full-face facial hair removal for a smooth canvas.', 30, 1200, FALSE, TRUE, 2),
      (v_beauty_id, 'Upper lip threading', 'Quick, hygienic upper lip threading.', 10, 300, FALSE, TRUE, 3),
      (v_beauty_id, 'Cleanup', 'Express pore-clearing steam, exfoliation, and soothing mask.', 45, 2000, FALSE, TRUE, 4),
      (v_beauty_id, 'Facial treatment', 'Deep cleansing, dead-cell renewal, hydration & luminous glow facial.', 60, 3500, FALSE, TRUE, 5),
      (v_beauty_id, 'Waxing', 'Hygienic, gentle warm wax treatment for silky smooth skin.', 60, 2500, FALSE, TRUE, 6),
      (v_beauty_id, 'Manicure', 'Cuticle care, nail shaping, exfoliation, and glossy polish.', 45, 2000, FALSE, TRUE, 7),
      (v_beauty_id, 'Pedicure', 'Warm soak, heel smoothing, massage, and classic polish finish.', 60, 2500, FALSE, TRUE, 8),
      (v_beauty_id, 'Nail art', 'Custom delicate French, pearl, floral, or gold-leaf nail artistry.', 60, 2000, FALSE, TRUE, 9);

    -- D. Makeup services
    INSERT INTO public.services (category_id, name, description, duration_minutes, price_lkr, is_consultation, is_available, sort_order) VALUES
      (v_makeup_id, 'Party makeup', 'Luminous soft-glam makeup with lashes for evening events.', 90, 4000, FALSE, TRUE, 1),
      (v_makeup_id, 'Birthday shoot makeup', 'Photo-ready radiant makeup crafted for studio & outdoor shoots.', 90, 4500, FALSE, TRUE, 2),
      (v_makeup_id, 'Special occasion makeup', 'Signature full-glam look designed to stay flawless all day.', 90, 5000, FALSE, TRUE, 3);
  END IF;
END $$;

INSERT INTO public.business_hours (day_of_week, day_name, is_open, open_time, close_time) VALUES
  (0, 'Sunday', TRUE, '09:00', '17:00'),
  (1, 'Monday', TRUE, '09:00', '18:00'),
  (2, 'Tuesday', TRUE, '09:00', '18:00'),
  (3, 'Wednesday', TRUE, '09:00', '18:00'),
  (4, 'Thursday', TRUE, '09:00', '18:00'),
  (5, 'Friday', TRUE, '09:00', '18:00'),
  (6, 'Saturday', TRUE, '09:00', '18:00')
ON CONFLICT (day_of_week) DO NOTHING;

INSERT INTO public.gallery_images (title, category, image_url, alt_text, sort_order)
SELECT v.title, v.category, v.image_url, v.alt_text, v.sort_order
FROM (VALUES
  ('Kandyan Bridal Elegance', 'Bridal', '/images/portfolio-bridal.jpg', 'Sri Lankan Kandyan bride dressed in ivory and champagne gold Osariya with jasmine florals at Salon Ima & Bridal', 1),
  ('Silky Hair Spa & Sculpted Waves', 'Hair', '/images/portfolio-hair.jpg', 'Glossy sculpted hair styling and nourishing treatment at Salon Ima & Bridal Avissawella', 2),
  ('Soft Glam Makeup & Pearl Nail Art', 'Makeup & Nails', '/images/portfolio-makeup-nails.jpg', 'Bridal soft-glam eye makeup and delicate champagne pearl manicure', 3),
  ('Signature Salon Experience', 'Beauty', '/images/hero-salon.jpg', 'Warm luxury beauty studio suite at Salon Ima & Bridal', 4)
) AS v(title, category, image_url, alt_text, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.gallery_images);

INSERT INTO public.testimonials (customer_name, service_tag, rating, quote, is_featured)
SELECT v.customer_name, v.service_tag, v.rating, v.quote, v.is_featured
FROM (VALUES
  ('Nethmi Perera', 'Kandyan Bridal Dressing', 5, 'Imalka made me feel like royalty on my wedding day. My Osariya drape stayed flawless from the Poruwa ceremony until the very last dance, and the makeup looked radiant in every photo.', TRUE),
  ('Kavindi Jayasinghe', 'Hair Spa & Conditioner Treatment', 5, 'The warmest, cleanest salon in Avissawella! My hair felt noticeably softer and shinier right after the Hair Spa & Conditioner treatment, and booking my time online was effortless.', TRUE),
  ('Dilani Wickramasinghe', 'Facial Treatment & Eyebrow Shaping', 5, 'Loved the deep cleansing glow facial before my sister''s homecoming. Imalka takes time to explain every step and uses gentle products without rushing.', TRUE),
  ('Tharushi Fernando', 'Party Makeup & Hair Styling', 5, 'Booked party makeup and soft waves for an evening wedding. The base never creased even in the humidity, and everyone kept asking where I got ready!', TRUE)
) AS v(customer_name, service_tag, rating, quote, is_featured)
WHERE NOT EXISTS (SELECT 1 FROM public.testimonials);

INSERT INTO public.special_offers (title, subtitle, original_price_lkr, offer_price_lkr, badge_text, benefits_json, image_url, is_active, sort_order)
SELECT v.title, v.subtitle, v.original_price_lkr, v.offer_price_lkr, v.badge_text, v.benefits_json, v.image_url, v.is_active, v.sort_order
FROM (VALUES
  (
    'Hair Treatment Special Offer',
    'Conditioner Treatment (Rs. 2,000), Hair Spa Treatment (Rs. 2,000) & Oil Treatment (Rs. 1,000)',
    3000,
    2000,
    'Limited Time Offer',
    '["Conditioner Treatment: LKR 3,000 → LKR 2,000", "Hair Spa Treatment: LKR 3,000 → LKR 2,000", "Oil Treatment: LKR 1,500 → LKR 1,000", "Deep nourishment, reduced hair fall & silky shine"]'::jsonb,
    '/images/offer-hair-treatment.jpg',
    TRUE,
    1
  ),
  (
    'Facial Special Offer',
    'Reveal Your Natural Glow — Deep Cleansing, Hydration & Dead Cell Renewal',
    3000,
    2500,
    'Beauty Favorite',
    '["Deep Cleansing & Pore Detox", "Skin Nourishment & Hydration", "Gentle Dead Cell Removal", "Soft, Smooth & Luminous Finish"]'::jsonb,
    '/images/offer-facial.jpg',
    TRUE,
    2
  ),
  (
    '2026 Bridal Consultation Suite',
    'Complimentary 1-on-1 bridal styling & Osariya draping consultation with Imalka',
    NULL,
    NULL,
    'Bridal Exclusive',
    '["Kandyan, Tamil & Modern Bridal Dressing", "Custom Jewelry & Floral Styling Advice", "Dedicated Homecoming & Going-Away Packages"]'::jsonb,
    '/images/portfolio-bridal.jpg',
    TRUE,
    3
  )
) AS v(title, subtitle, original_price_lkr, offer_price_lkr, badge_text, benefits_json, image_url, is_active, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.special_offers);

INSERT INTO public.salon_settings (key, value) VALUES
  ('salon_name', 'Salon Ima & Bridal'),
  ('owner_name', 'Imalka'),
  ('tagline', 'Beauty Is Our Passion'),
  ('address', 'Colombo Road, Avissawella, Sri Lanka'),
  ('whatsapp_number', '94771234567'),
  ('phone_display', '+94 77 123 4567'),
  ('email', 'hello@salonima.lk'),
  ('instagram_url', 'https://instagram.com/salonimaandbridal'),
  ('facebook_url', 'https://facebook.com/salonimaandbridal'),
  ('pending_hold_minutes', '30'),
  ('slot_interval_minutes', '30'),
  ('payment_policy', 'Pay directly at the salon upon completion of your appointment. No online card payment or advance deposit is required for standard salon bookings.'),
  ('google_maps_url', 'https://maps.google.com/?q=Avissawella,Sri+Lanka')
ON CONFLICT (key) DO NOTHING;

-- Optional Supabase Storage bucket for owner portfolio uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('salon-gallery', 'salon-gallery', TRUE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read salon-gallery" ON storage.objects;
CREATE POLICY "Public read salon-gallery" ON storage.objects
  FOR SELECT USING (bucket_id = 'salon-gallery');
