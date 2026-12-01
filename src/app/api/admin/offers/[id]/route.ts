import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminDeleteOffer, adminUpdateOffer } from "@/lib/salon-service";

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

  const body = (await request.json()) as Record<string, unknown>;
  const patch: Parameters<typeof adminUpdateOffer>[1] = {};

  if (typeof body.title === "string") {
    patch.title = sanitizeText(body.title, 140);
  }
  if (typeof body.subtitle === "string") {
    patch.subtitle = sanitizeText(body.subtitle, 280);
  }
  if (typeof body.badge_text === "string") {
    patch.badge_text = sanitizeText(body.badge_text, 60);
  }
  if (body.original_price_lkr !== undefined) {
    patch.original_price_lkr =
      body.original_price_lkr === null || body.original_price_lkr === ""
        ? null
        : Number(body.original_price_lkr);
  }
  if (body.offer_price_lkr !== undefined) {
    patch.offer_price_lkr =
      body.offer_price_lkr === null || body.offer_price_lkr === ""
        ? null
        : Number(body.offer_price_lkr);
  }
  if (Array.isArray(body.benefits)) {
    patch.benefits = body.benefits
      .map((b) => sanitizeText(b, 140))
      .filter(Boolean);
  }
  if (body.image_url !== undefined) {
    patch.image_url = sanitizeText(body.image_url, 400) || null;
  }
  if (body.valid_until !== undefined) {
    patch.valid_until = sanitizeText(body.valid_until, 20) || null;
  }
  if (body.is_active !== undefined) {
    patch.is_active = Boolean(body.is_active);
  }

  const offer = await adminUpdateOffer(offerId, patch);
  if (!offer) {
    return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  }

  return NextResponse.json({ offer });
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

  const ok = await adminDeleteOffer(offerId);
  if (!ok) {
    return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
