import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const offerId = Number(id);
  if (!Number.isInteger(offerId) || offerId <= 0) {
    return NextResponse.json({ error: "Invalid offer ID." }, { status: 400 });
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM special_offers WHERE id = ?")
    .get(offerId) as
    | {
        id: number;
        title: string;
        subtitle: string;
        original_price_lkr: number | null;
        offer_price_lkr: number | null;
        badge_text: string;
        benefits_json: string;
        image_url: string | null;
        valid_until: string | null;
        is_active: number;
      }
    | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const title =
    typeof body.title === "string" ? sanitizeText(body.title, 140) : existing.title;
  const subtitle =
    typeof body.subtitle === "string"
      ? sanitizeText(body.subtitle, 280)
      : existing.subtitle;
  const badgeText =
    typeof body.badge_text === "string"
      ? sanitizeText(body.badge_text, 60)
      : existing.badge_text;
  const originalPrice =
    body.original_price_lkr !== undefined
      ? body.original_price_lkr === null || body.original_price_lkr === ""
        ? null
        : Number(body.original_price_lkr)
      : existing.original_price_lkr;
  const offerPrice =
    body.offer_price_lkr !== undefined
      ? body.offer_price_lkr === null || body.offer_price_lkr === ""
        ? null
        : Number(body.offer_price_lkr)
      : existing.offer_price_lkr;
  const benefits = Array.isArray(body.benefits)
    ? body.benefits.map((b) => sanitizeText(b, 140)).filter(Boolean)
    : (JSON.parse(existing.benefits_json || "[]") as string[]);
  const imageUrl =
    body.image_url !== undefined
      ? sanitizeText(body.image_url, 400) || null
      : existing.image_url;
  const validUntil =
    body.valid_until !== undefined
      ? sanitizeText(body.valid_until, 20) || null
      : existing.valid_until;
  const isActive =
    body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;

  db.prepare(
    `UPDATE special_offers
     SET title = ?, subtitle = ?, original_price_lkr = ?, offer_price_lkr = ?,
         badge_text = ?, benefits_json = ?, image_url = ?, valid_until = ?, is_active = ?
     WHERE id = ?`
  ).run(
    title,
    subtitle,
    originalPrice,
    offerPrice,
    badgeText,
    JSON.stringify(benefits),
    imageUrl,
    validUntil,
    isActive,
    offerId
  );

  const row = db
    .prepare("SELECT * FROM special_offers WHERE id = ?")
    .get(offerId) as Record<string, unknown>;

  return NextResponse.json({ offer: { ...row, benefits } });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const offerId = Number(id);
  if (!Number.isInteger(offerId) || offerId <= 0) {
    return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
  }

  const db = getDb();
  const res = db.prepare("DELETE FROM special_offers WHERE id = ?").run(offerId);
  if (res.changes === 0) {
    return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
