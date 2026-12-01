import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import {
  adminDeleteTestimonial,
  adminUpdateTestimonial,
} from "@/lib/salon-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const patch: Parameters<typeof adminUpdateTestimonial>[1] = {};
  if (typeof body.customer_name === "string") {
    patch.customer_name = sanitizeText(body.customer_name, 100);
  }
  if (typeof body.service_tag === "string") {
    patch.service_tag = sanitizeText(body.service_tag, 100);
  }
  if (body.rating !== undefined) {
    patch.rating = Math.min(5, Math.max(1, Math.round(Number(body.rating))));
  }
  if (typeof body.quote === "string") {
    patch.quote = sanitizeText(body.quote, 600);
  }
  if (body.is_featured !== undefined) {
    patch.is_featured = Boolean(body.is_featured);
  }

  const updated = await adminUpdateTestimonial(itemId, patch);
  if (!updated) {
    return NextResponse.json({ error: "Testimonial not found." }, { status: 404 });
  }

  return NextResponse.json({ testimonial: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
  }

  const ok = await adminDeleteTestimonial(itemId);
  if (!ok) {
    return NextResponse.json({ error: "Testimonial not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
