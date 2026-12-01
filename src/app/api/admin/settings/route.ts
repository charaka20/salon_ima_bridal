import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb, getSettingsMap } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";

const ALLOWED_SETTING_KEYS = new Set([
  "salon_name",
  "owner_name",
  "tagline",
  "address",
  "whatsapp_number",
  "phone_display",
  "email",
  "instagram_url",
  "facebook_url",
  "pending_hold_minutes",
  "slot_interval_minutes",
  "payment_policy",
  "google_maps_url",
]);

export async function PUT(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const db = getDb();

    const stmt = db.prepare(
      `INSERT INTO salon_settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    );

    db.exec("BEGIN IMMEDIATE;");
    try {
      for (const [key, rawVal] of Object.entries(body)) {
        if (!ALLOWED_SETTING_KEYS.has(key)) continue;
        const val = sanitizeText(String(rawVal ?? ""), 500);
        if (key === "pending_hold_minutes") {
          const num = Math.max(5, Math.min(240, Number(val) || 30));
          stmt.run(key, String(num));
        } else if (key === "slot_interval_minutes") {
          const num = Math.max(15, Math.min(60, Number(val) || 30));
          stmt.run(key, String(num));
        } else {
          stmt.run(key, val);
        }
      }
      db.exec("COMMIT;");
    } catch (innerErr) {
      db.exec("ROLLBACK;");
      throw innerErr;
    }

    return NextResponse.json({ settings: getSettingsMap(db) });
  } catch (error) {
    console.error("PUT /api/admin/settings error:", error);
    return NextResponse.json(
      { error: "Unable to save salon settings." },
      { status: 500 }
    );
  }
}
