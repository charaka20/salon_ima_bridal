import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import type { TestimonialRecord } from "@/lib/types";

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

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM testimonials WHERE id = ?")
    .get(itemId) as unknown as TestimonialRecord | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Testimonial not found." }, { status: 404 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const customerName =
    typeof body.customer_name === "string"
      ? sanitizeText(body.customer_name, 100)
      : existing.customer_name;
  const serviceTag =
    typeof body.service_tag === "string"
      ? sanitizeText(body.service_tag, 100)
      : existing.service_tag;
  const rating =
    body.rating !== undefined
      ? Math.min(5, Math.max(1, Math.round(Number(body.rating))))
      : existing.rating;
  const quote =
    typeof body.quote === "string"
      ? sanitizeText(body.quote, 600)
      : existing.quote;
  const isFeatured =
    body.is_featured !== undefined
      ? body.is_featured
        ? 1
        : 0
      : existing.is_featured;

  db.prepare(
    "UPDATE testimonials SET customer_name = ?, service_tag = ?, rating = ?, quote = ?, is_featured = ? WHERE id = ?"
  ).run(customerName, serviceTag, rating, quote, isFeatured, itemId);

  const updated = db
    .prepare("SELECT * FROM testimonials WHERE id = ?")
    .get(itemId) as unknown as TestimonialRecord;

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

  const db = getDb();
  const res = db.prepare("DELETE FROM testimonials WHERE id = ?").run(itemId);
  if (res.changes === 0) {
    return NextResponse.json({ error: "Testimonial not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
