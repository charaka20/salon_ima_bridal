import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import type { TestimonialRecord } from "@/lib/types";

export async function POST(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const customerName = sanitizeText(body.customer_name, 100);
    const serviceTag = sanitizeText(body.service_tag, 100);
    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating || 5))));
    const quote = sanitizeText(body.quote, 600);
    const isFeatured = body.is_featured === false || body.is_featured === 0 ? 0 : 1;

    if (customerName.length < 2 || quote.length < 5) {
      return NextResponse.json(
        { error: "Customer name and review quote are required." },
        { status: 400 }
      );
    }

    const db = getDb();
    const res = db
      .prepare(
        "INSERT INTO testimonials (customer_name, service_tag, rating, quote, is_featured) VALUES (?, ?, ?, ?, ?)"
      )
      .run(customerName, serviceTag || "Salon Guest", rating, quote, isFeatured);

    const record = db
      .prepare("SELECT * FROM testimonials WHERE id = ?")
      .get(Number(res.lastInsertRowid)) as unknown as TestimonialRecord;

    return NextResponse.json({ testimonial: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/testimonials error:", error);
    return NextResponse.json(
      { error: "Unable to add testimonial." },
      { status: 500 }
    );
  }
}
