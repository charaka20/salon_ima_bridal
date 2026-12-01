import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.ts";
import type { SalonSettingsMap } from "./types";

const globalForDb = globalThis as unknown as {
  __salonImaDb?: DatabaseSync;
};

export function createDatabaseConnection(dbFilePath: string): DatabaseSync {
  const dir = path.dirname(dbFilePath);
  if (dbFilePath !== ":memory:" && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbFilePath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA foreign_keys = ON;");
  initializeSchemaAndSeed(db);
  return db;
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__salonImaDb) {
    const isReadOnlyDeployment =
      process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
    const defaultPath =
      process.env.SALON_DB_PATH ||
      (isReadOnlyDeployment
        ? path.join("/tmp", "salon.db")
        : path.join(process.cwd(), "data", "salon.db"));
    globalForDb.__salonImaDb = createDatabaseConnection(defaultPath);
  }
  return globalForDb.__salonImaDb;
}

export function initializeSchemaAndSeed(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_bridal INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES service_categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
      price_lkr INTEGER,
      is_consultation INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL UNIQUE,
      whatsapp TEXT NOT NULL,
      email TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_ref TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_mobile TEXT NOT NULL,
      customer_whatsapp TEXT NOT NULL,
      customer_email TEXT,
      appointment_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      start_minutes INTEGER NOT NULL,
      end_minutes INTEGER NOT NULL,
      total_duration_minutes INTEGER NOT NULL CHECK (total_duration_minutes > 0),
      total_estimated_lkr INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'completed', 'expired')),
      customer_notes TEXT NOT NULL DEFAULT '',
      internal_note TEXT NOT NULL DEFAULT '',
      hold_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_appointments_date_status
      ON appointments (appointment_date, status);

    CREATE TABLE IF NOT EXISTS appointment_services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
      service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
      service_name_snapshot TEXT NOT NULL,
      price_lkr_snapshot INTEGER,
      duration_minutes_snapshot INTEGER NOT NULL,
      is_consultation_snapshot INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS bridal_consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      consultation_ref TEXT NOT NULL UNIQUE,
      bridal_service_type TEXT NOT NULL,
      wedding_date TEXT NOT NULL,
      event_location TEXT NOT NULL,
      preferred_consultation_date TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_mobile TEXT NOT NULL,
      customer_whatsapp TEXT NOT NULL,
      customer_email TEXT,
      notes TEXT NOT NULL DEFAULT '',
      internal_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'contacted', 'confirmed', 'declined', 'completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS business_hours (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day_of_week INTEGER NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6),
      day_name TEXT NOT NULL,
      is_open INTEGER NOT NULL DEFAULT 1,
      open_time TEXT NOT NULL DEFAULT '09:00',
      close_time TEXT NOT NULL DEFAULT '18:00',
      break_start TEXT,
      break_end TEXT
    );

    CREATE TABLE IF NOT EXISTS blocked_dates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      blocked_date TEXT NOT NULL UNIQUE,
      reason TEXT NOT NULL DEFAULT 'Salon Closed / Holiday',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blocked_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slot_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT 'Owner Unavailable',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gallery_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT NOT NULL,
      alt_text TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS testimonials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      service_tag TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
      quote TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS special_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      original_price_lkr INTEGER,
      offer_price_lkr INTEGER,
      badge_text TEXT NOT NULL DEFAULT 'Special Offer',
      benefits_json TEXT NOT NULL DEFAULT '[]',
      image_url TEXT,
      valid_until TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS salon_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData(db);
}

function seedInitialData(db: DatabaseSync): void {
  // 1. Seed default owner admin if none exists
  const adminCount = db
    .prepare("SELECT COUNT(*) as cnt FROM admins")
    .get() as { cnt: number };
  if (adminCount.cnt === 0) {
    const defaultEmail = process.env.ADMIN_DEFAULT_EMAIL || "imalka@salonima.lk";
    const defaultPass = process.env.ADMIN_DEFAULT_PASSWORD || "SalonIma@2026";
    db.prepare(
      "INSERT INTO admins (email, name, password_hash, role) VALUES (?, ?, ?, ?)"
    ).run(defaultEmail.toLowerCase(), "Imalka", hashPassword(defaultPass), "owner");
  }

  // 2. Seed service categories & services if empty
  const catCount = db
    .prepare("SELECT COUNT(*) as cnt FROM service_categories")
    .get() as { cnt: number };

  if (catCount.cnt === 0) {
    const insertCat = db.prepare(
      "INSERT INTO service_categories (slug, name, description, sort_order, is_bridal) VALUES (?, ?, ?, ?, ?)"
    );
    const hairId = Number(
      insertCat.run(
        "hair",
        "Hair Services",
        "Nourishing treatments, precision colouring, and effortless styling tailored to your hair texture.",
        1,
        0
      ).lastInsertRowid
    );
    const bridalId = Number(
      insertCat.run(
        "bridal",
        "Bridal Services",
        "Bespoke Kandyan, Tamil, and modern bridal dressing with private consultations and personalised trials.",
        2,
        1
      ).lastInsertRowid
    );
    const beautyId = Number(
      insertCat.run(
        "beauty",
        "Beauty Services",
        "Gentle facials, threading, waxing, and manicure & pedicure care for luminous everyday confidence.",
        3,
        0
      ).lastInsertRowid
    );
    const makeupId = Number(
      insertCat.run(
        "makeup",
        "Makeup Services",
        "Long-wear, camera-ready soft glam and editorial looks for parties, shoots, and special occasions.",
        4,
        0
      ).lastInsertRowid
    );

    const insertSvc = db.prepare(
      `INSERT INTO services
        (category_id, name, description, duration_minutes, price_lkr, is_consultation, is_available, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    );

    // A. Hair services
    const hairServices: Array<[string, string, number, number]> = [
      ["Hair colouring", "Vibrant global colour or root touch-up with shine protection.", 120, 8000],
      ["Hair spa treatment", "Deep nourishment spa ritual for stronger, healthier strands.", 120, 5000],
      ["Conditioner treatment", "Intensive keratin-rich conditioning for silky, smooth & shiny hair.", 120, 3500],
      ["Oil treatment", "Warm botanical scalp & root massage promoting thicker, longer hair.", 120, 3000],
      ["Hair washing", "Refreshing salon cleanse, scalp massage, and quick blow-dry finish.", 45, 1000],
      ["Hair styling", "Sculpted curls, sleek blowout, or elegant event updo.", 60, 2500],
    ];
    hairServices.forEach(([name, desc, dur, price], idx) =>
      insertSvc.run(hairId, name, desc, dur, price, 0, idx + 1)
    );

    // B. Bridal services (Consultation-based)
    const bridalServices: Array<[string, string, number]> = [
      ["Bridal dressing", "Complete modern bridal saree or gown dressing with veil & jewelry pinning.", 240],
      ["Bridal hair styling", "Structured bridal updo or traditional jasmine-adorned styling.", 120],
      ["Bridal makeup", "HD long-wear bridal makeup tailored to your skin undertone and lighting.", 120],
      ["Kandyan bridal dressing", "Authentic Osariya draping with traditional Sri Lankan bridal craftsmanship.", 300],
      ["Tamil bridal dressing", "Traditional Kanjeevaram bridal saree draping and floral hair setting.", 300],
      ["Homecoming dressing", "Radiant homecoming styling and red-gold or pastel saree draping.", 240],
      ["Going away dressing", "Refined, comfortable going-away outfit and sleek hair restyling.", 240],
      ["Engagement dressing", "Soft romantic glam and modern outfit draping for your engagement day.", 180],
    ];
    bridalServices.forEach(([name, desc, dur], idx) =>
      insertSvc.run(bridalId, name, desc, dur, null, 1, idx + 1)
    );

    // C. Beauty services
    const beautyServices: Array<[string, string, number, number]> = [
      ["Eyebrows threading", "Clean, symmetrical arch shaping tailored to your brow bone.", 15, 500],
      ["Full face threading", "Gentle full-face facial hair removal for a smooth canvas.", 30, 1200],
      ["Upper lip threading", "Quick, hygienic upper lip threading.", 10, 300],
      ["Cleanup", "Express pore-clearing steam, exfoliation, and soothing mask.", 45, 2000],
      ["Facial treatment", "Deep cleansing, dead-cell renewal, hydration & luminous glow facial.", 60, 3500],
      ["Waxing", "Hygienic, gentle warm wax treatment for silky smooth skin.", 60, 2500],
      ["Manicure", "Cuticle care, nail shaping, exfoliation, and glossy polish.", 45, 2000],
      ["Pedicure", "Warm soak, heel smoothing, massage, and classic polish finish.", 60, 2500],
      ["Nail art", "Custom delicate French, pearl, floral, or gold-leaf nail artistry.", 60, 2000],
    ];
    beautyServices.forEach(([name, desc, dur, price], idx) =>
      insertSvc.run(beautyId, name, desc, dur, price, 0, idx + 1)
    );

    // D. Makeup services
    const makeupServices: Array<[string, string, number, number]> = [
      ["Party makeup", "Luminous soft-glam makeup with lashes for evening events.", 90, 4000],
      ["Birthday shoot makeup", "Photo-ready radiant makeup crafted for studio & outdoor shoots.", 90, 4500],
      ["Special occasion makeup", "Signature full-glam look designed to stay flawless all day.", 90, 5000],
    ];
    makeupServices.forEach(([name, desc, dur, price], idx) =>
      insertSvc.run(makeupId, name, desc, dur, price, 0, idx + 1)
    );
  }

  // 3. Seed business hours (0=Sunday .. 6=Saturday)
  const hoursCount = db
    .prepare("SELECT COUNT(*) as cnt FROM business_hours")
    .get() as { cnt: number };
  if (hoursCount.cnt === 0) {
    const days = [
      [0, "Sunday", 1, "09:00", "17:00"],
      [1, "Monday", 1, "09:00", "18:00"],
      [2, "Tuesday", 1, "09:00", "18:00"],
      [3, "Wednesday", 1, "09:00", "18:00"],
      [4, "Thursday", 1, "09:00", "18:00"],
      [5, "Friday", 1, "09:00", "18:00"],
      [6, "Saturday", 1, "09:00", "18:00"],
    ] as const;
    const stmt = db.prepare(
      "INSERT INTO business_hours (day_of_week, day_name, is_open, open_time, close_time) VALUES (?, ?, ?, ?, ?)"
    );
    for (const d of days) stmt.run(...d);
  }

  // 4. Seed gallery images
  const galleryCount = db
    .prepare("SELECT COUNT(*) as cnt FROM gallery_images")
    .get() as { cnt: number };
  if (galleryCount.cnt === 0) {
    const stmt = db.prepare(
      "INSERT INTO gallery_images (title, category, image_url, alt_text, sort_order) VALUES (?, ?, ?, ?, ?)"
    );
    stmt.run(
      "Kandyan Bridal Elegance",
      "Bridal",
      "/images/portfolio-bridal.jpg",
      "Sri Lankan Kandyan bride dressed in ivory and champagne gold Osariya with jasmine florals at Salon Ima & Bridal",
      1
    );
    stmt.run(
      "Silky Hair Spa & Sculpted Waves",
      "Hair",
      "/images/portfolio-hair.jpg",
      "Glossy sculpted hair styling and nourishing treatment at Salon Ima & Bridal Avissawella",
      2
    );
    stmt.run(
      "Soft Glam Makeup & Pearl Nail Art",
      "Makeup & Nails",
      "/images/portfolio-makeup-nails.jpg",
      "Bridal soft-glam eye makeup and delicate champagne pearl manicure",
      3
    );
    stmt.run(
      "Signature Salon Experience",
      "Beauty",
      "/images/hero-salon.jpg",
      "Warm luxury beauty studio suite at Salon Ima & Bridal",
      4
    );
  }

  // 5. Seed testimonials
  const testCount = db
    .prepare("SELECT COUNT(*) as cnt FROM testimonials")
    .get() as { cnt: number };
  if (testCount.cnt === 0) {
    const stmt = db.prepare(
      "INSERT INTO testimonials (customer_name, service_tag, rating, quote, is_featured) VALUES (?, ?, ?, ?, 1)"
    );
    stmt.run(
      "Nethmi Perera",
      "Kandyan Bridal Dressing",
      5,
      "Imalka made me feel like royalty on my wedding day. My Osariya drape stayed flawless from the Poruwa ceremony until the very last dance, and the makeup looked radiant in every photo."
    );
    stmt.run(
      "Kavindi Jayasinghe",
      "Hair Spa & Conditioner Treatment",
      5,
      "The warmest, cleanest salon in Avissawella! My hair felt noticeably softer and shinier right after the Hair Spa & Conditioner treatment, and booking my time online was effortless."
    );
    stmt.run(
      "Dilani Wickramasinghe",
      "Facial Treatment & Eyebrow Shaping",
      5,
      "Loved the deep cleansing glow facial before my sister's homecoming. Imalka takes time to explain every step and uses gentle products without rushing."
    );
    stmt.run(
      "Tharushi Fernando",
      "Party Makeup & Hair Styling",
      5,
      "Booked party makeup and soft waves for an evening wedding. The base never creased even in the humidity, and everyone kept asking where I got ready!"
    );
  }

  // 6. Seed special offers (matching uploaded Salon Ima & Bridal promotional flyers)
  const offerCount = db
    .prepare("SELECT COUNT(*) as cnt FROM special_offers")
    .get() as { cnt: number };
  if (offerCount.cnt === 0) {
    const stmt = db.prepare(
      `INSERT INTO special_offers
        (title, subtitle, original_price_lkr, offer_price_lkr, badge_text, benefits_json, image_url, valid_until, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?)`
    );
    stmt.run(
      "Hair Treatment Special Offer",
      "Conditioner Treatment (Rs. 2,000), Hair Spa Treatment (Rs. 2,000) & Oil Treatment (Rs. 1,000)",
      3000,
      2000,
      "Limited Time Offer",
      JSON.stringify([
        "Conditioner Treatment: LKR 3,000 → LKR 2,000",
        "Hair Spa Treatment: LKR 3,000 → LKR 2,000",
        "Oil Treatment: LKR 1,500 → LKR 1,000",
        "Deep nourishment, reduced hair fall & silky shine",
      ]),
      "/images/offer-hair-treatment.jpg",
      1
    );
    stmt.run(
      "Facial Special Offer",
      "Reveal Your Natural Glow — Deep Cleansing, Hydration & Dead Cell Renewal",
      3000,
      2500,
      "Beauty Favorite",
      JSON.stringify([
        "Deep Cleansing & Pore Detox",
        "Skin Nourishment & Hydration",
        "Gentle Dead Cell Removal",
        "Soft, Smooth & Luminous Finish",
      ]),
      "/images/offer-facial.jpg",
      2
    );
    stmt.run(
      "2026 Bridal Consultation Suite",
      "Complimentary 1-on-1 bridal styling & Osariya draping consultation with Imalka",
      null,
      null,
      "Bridal Exclusive",
      JSON.stringify([
        "Kandyan, Tamil & Modern Bridal Dressing",
        "Custom Jewelry & Floral Styling Advice",
        "Dedicated Homecoming & Going-Away Packages",
      ]),
      "/images/portfolio-bridal.jpg",
      3
    );
  }

  // 7. Seed salon settings
  const settingsCount = db
    .prepare("SELECT COUNT(*) as cnt FROM salon_settings")
    .get() as { cnt: number };
  if (settingsCount.cnt === 0) {
    const defaults: SalonSettingsMap = {
      salon_name: "Salon Ima & Bridal",
      owner_name: "Imalka",
      tagline: "Beauty Is Our Passion",
      address: "Colombo Road, Avissawella, Sri Lanka",
      whatsapp_number: "94771234567",
      phone_display: "+94 77 123 4567",
      email: "hello@salonima.lk",
      instagram_url: "https://instagram.com/salonimaandbridal",
      facebook_url: "https://facebook.com/salonimaandbridal",
      pending_hold_minutes: "30",
      slot_interval_minutes: "30",
      payment_policy:
        "Pay directly at the salon upon completion of your appointment. No online card payment or advance deposit is required for standard salon bookings.",
      google_maps_url: "https://maps.google.com/?q=Avissawella,Sri+Lanka",
    };
    const stmt = db.prepare(
      "INSERT INTO salon_settings (key, value) VALUES (?, ?)"
    );
    for (const [k, v] of Object.entries(defaults)) {
      stmt.run(k, v);
    }
  }
}

export function getSettingsMap(db: DatabaseSync): SalonSettingsMap {
  const rows = db
    .prepare("SELECT key, value FROM salon_settings")
    .all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map as SalonSettingsMap;
}
