import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";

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
    const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;

    if (title.length < 2) {
      return NextResponse.json(
        { error: "Offer title is required." },
        { status: 400 }
      );
    }

    const db = getDb();
    const maxSort = db
      .prepare("SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM special_offers")
      .get() as { max_sort: number };

    const res = db
      .prepare(
        `INSERT INTO special_offers
          (title, subtitle, original_price_lkr, offer_price_lkr, badge_text, benefits_json, image_url, valid_until, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title,
        subtitle,
        originalPrice,
        offerPrice,
        badgeText,
        JSON.stringify(benefits),
        imageUrl,
        validUntil,
        isActive,
        maxSort.max_sort + 1
      );

    const row = db
      .prepare("SELECT * FROM special_offers WHERE id = ?")
      .get(Number(res.lastInsertRowid)) as Record<string, unknown>;

    return NextResponse.json(
      {
        offer: {
          ...row,
          benefits,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/admin/offers error:", error);
    return NextResponse.json(
      { error: "Unable to create offer." },
      { status: 500 }
    );
  }
}
