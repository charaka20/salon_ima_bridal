-- ============================================================================
-- Salon Ima & Bridal — Production PostgreSQL / Supabase Schema
-- Timezone standard: Asia/Colombo (Sri Lanka)
-- Currency: LKR
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Admins (owner accounts linked to Supabase Auth or internal profiles)
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- Public read-only catalog & availability policies
CREATE POLICY "Public read categories" ON public.service_categories FOR SELECT USING (true);
CREATE POLICY "Public read services" ON public.services FOR SELECT USING (true);
CREATE POLICY "Public read hours" ON public.business_hours FOR SELECT USING (true);
CREATE POLICY "Public read blocked_dates" ON public.blocked_dates FOR SELECT USING (true);
CREATE POLICY "Public read blocked_slots" ON public.blocked_slots FOR SELECT USING (true);
CREATE POLICY "Public read gallery" ON public.gallery_images FOR SELECT USING (true);
CREATE POLICY "Public read testimonials" ON public.testimonials FOR SELECT USING (true);
CREATE POLICY "Public read offers" ON public.special_offers FOR SELECT USING (is_active = true);
CREATE POLICY "Public read settings" ON public.salon_settings FOR SELECT USING (true);

-- Admin full access helper check
CREATE OR REPLACE FUNCTION public.is_salon_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins WHERE auth_user_id = auth.uid()
  );
$$;

CREATE POLICY "Admin full appointments" ON public.appointments
  FOR ALL USING (public.is_salon_admin()) WITH CHECK (public.is_salon_admin());
CREATE POLICY "Admin full customers" ON public.customers
  FOR ALL USING (public.is_salon_admin()) WITH CHECK (public.is_salon_admin());
CREATE POLICY "Admin full consultations" ON public.bridal_consultations
  FOR ALL USING (public.is_salon_admin()) WITH CHECK (public.is_salon_admin());
