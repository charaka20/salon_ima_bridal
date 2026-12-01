import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminAddOffer } from "@/lib/salon-service";

export async function POST(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const title = sanitizeText(body.title, 140);
    const subtitle = sanitizeText(body.subtitle, 280);
    const badgeText = sanitizeText(body.badge_text, 60) || "Special Offer";
    const originalPrice =
      body.original_price_lkr !== null &&
      body.original_price_lkr !== undefined &&
      body.original_price_lkr !== ""
        ? Number(body.original_price_lkr)
        : null;
    const offerPrice =
      body.offer_price_lkr !== null &&
      body.offer_price_lkr !== undefined &&
      body.offer_price_lkr !== ""
        ? Number(body.offer_price_lkr)
        : null;
    const benefits = Array.isArray(body.benefits)
      ? body.benefits.map((b) => sanitizeText(b, 140)).filter(Boolean)
      : [];
    const imageUrl = sanitizeText(body.image_url, 400) || null;
    const validUntil = sanitizeText(body.valid_until, 20) || null;
    const isActive =
      body.is_active === false || body.is_active === 0 ? false : true;

    if (title.length < 2) {
      return NextResponse.json(
        { error: "Offer title is required." },
        { status: 400 }
      );
    }

    const offer = await adminAddOffer({
      title,
      subtitle,
      original_price_lkr: originalPrice,
      offer_price_lkr: offerPrice,
      badge_text: badgeText,
      benefits,
      image_url: imageUrl,
      valid_until: validUntil,
      is_active: isActive,
    });

    return NextResponse.json({ offer }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/offers error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to create offer.",
      },
      { status: 500 }
    );
  }
}
