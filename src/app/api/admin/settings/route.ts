import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminUpdateSettings } from "@/lib/salon-service";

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
    const entries: Array<{ key: string; value: string }> = [];

    for (const [key, rawVal] of Object.entries(body)) {
      if (!ALLOWED_SETTING_KEYS.has(key)) continue;
      const val = sanitizeText(String(rawVal ?? ""), 500);
      if (key === "pending_hold_minutes") {
        const num = Math.max(5, Math.min(240, Number(val) || 30));
        entries.push({ key, value: String(num) });
      } else if (key === "slot_interval_minutes") {
        const num = Math.max(15, Math.min(60, Number(val) || 30));
        entries.push({ key, value: String(num) });
      } else {
        entries.push({ key, value: val });
      }
    }

    const settings = await adminUpdateSettings(entries);
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("PUT /api/admin/settings error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to save salon settings.",
      },
      { status: 500 }
    );
  }
}
