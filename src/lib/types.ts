export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "cancelled"
  | "completed"
  | "expired";

export type BridalConsultationStatus =
  | "pending"
  | "contacted"
  | "confirmed"
  | "declined"
  | "completed";

export interface ServiceCategory {
  id: number;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  is_bridal: number;
}

export interface ServiceItem {
  id: number;
  category_id: number;
  category_slug?: string;
  category_name?: string;
  name: string;
  description: string;
  duration_minutes: number;
  price_lkr: number | null;
  is_consultation: number;
  is_available: number;
  sort_order: number;
}

export interface AppointmentServiceSnapshot {
  id: number;
  appointment_id: string | number;
  service_id: number | null;
  service_name_snapshot: string;
  price_lkr_snapshot: number | null;
  duration_minutes_snapshot: number;
  is_consultation_snapshot: number | boolean;
}

export interface AppointmentRecord {
  id: string | number;
  booking_ref: string;
  customer_id: string | number | null;
  customer_name: string;
  customer_mobile: string;
  customer_whatsapp: string;
  customer_email: string | null;
  appointment_date: string;
  start_time: string;
  end_time: string;
  start_minutes: number;
  end_minutes: number;
  total_duration_minutes: number;
  total_estimated_lkr: number;
  status: AppointmentStatus;
  customer_notes: string;
  internal_note: string;
  hold_expires_at: string | null;
  created_at: string;
  updated_at: string;
  services: AppointmentServiceSnapshot[];
}

export interface BridalConsultationRecord {
  id: string | number;
  consultation_ref: string;
  bridal_service_type: string;
  wedding_date: string;
  event_location: string;
  preferred_consultation_date: string;
  customer_name: string;
  customer_mobile: string;
  customer_whatsapp: string;
  customer_email: string | null;
  notes: string;
  internal_note: string;
  status: BridalConsultationStatus;
  created_at: string;
  updated_at: string;
}

export interface BusinessHourRecord {
  id: number;
  day_of_week: number;
  day_name: string;
  is_open: number;
  open_time: string;
  close_time: string;
  break_start: string | null;
  break_end: string | null;
}

export interface BlockedDateRecord {
  id: number;
  blocked_date: string;
  reason: string;
  created_at: string;
}

export interface BlockedSlotRecord {
  id: number;
  slot_date: string;
  start_time: string;
  end_time: string;
  reason: string;
  created_at: string;
}

export interface GalleryImageRecord {
  id: number;
  title: string;
  category: string;
  image_url: string;
  alt_text: string;
  sort_order: number;
  created_at: string;
}

export interface TestimonialRecord {
  id: number;
  customer_name: string;
  service_tag: string;
  rating: number;
  quote: string;
  is_featured: number;
  created_at: string;
}

export interface SpecialOfferRecord {
  id: number;
  title: string;
  subtitle: string;
  original_price_lkr: number | null;
  offer_price_lkr: number | null;
  badge_text: string;
  benefits: string[];
  image_url: string | null;
  valid_until: string | null;
  is_active: number;
  sort_order: number;
}

export interface SalonSettingsMap {
  salon_name: string;
  owner_name: string;
  tagline: string;
  address: string;
  whatsapp_number: string;
  phone_display: string;
  email: string;
  instagram_url: string;
  facebook_url: string;
  pending_hold_minutes: string;
  slot_interval_minutes: string;
  payment_policy: string;
  google_maps_url: string;
  [key: string]: string;
}
