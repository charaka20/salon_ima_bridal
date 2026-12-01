import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import type { ServiceItem } from "@/lib/types";

export async function POST(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const categoryId = Number(body.category_id);
    const name = sanitizeText(body.name, 120);
    const description = sanitizeText(body.description, 400);
    const durationMinutes = Number(body.duration_minutes);
    const isConsultation = body.is_consultation ? 1 : 0;
    const isAvailable = body.is_available === false || body.is_available === 0 ? 0 : 1;
    const priceLkr =
      isConsultation || body.price_lkr === null || body.price_lkr === ""
        ? null
        : Number(body.price_lkr);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return NextResponse.json(
        { error: "Please select a valid category." },
        { status: 400 }
      );
    }
    if (name.length < 2) {
      return NextResponse.json(
        { error: "Service name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
      return NextResponse.json(
        { error: "Duration must be a positive number of minutes." },
        { status: 400 }
      );
    }
    if (!isConsultation && (priceLkr === null || !Number.isFinite(priceLkr) || priceLkr < 0)) {
      return NextResponse.json(
        { error: "Please provide a valid LKR price for non-consultation services." },
        { status: 400 }
      );
    }

    const db = getDb();
    const maxSort = db
      .prepare(
        "SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM services WHERE category_id = ?"
      )
      .get(categoryId) as { max_sort: number };

    const res = db
      .prepare(
        `INSERT INTO services
          (category_id, name, description, duration_minutes, price_lkr, is_consultation, is_available, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        categoryId,
        name,
        description,
        durationMinutes,
        priceLkr,
        isConsultation,
        isAvailable,
        maxSort.max_sort + 1
      );

    const created = db
      .prepare(
        `SELECT s.*, c.slug AS category_slug, c.name AS category_name
         FROM services s
         JOIN service_categories c ON c.id = s.category_id
         WHERE s.id = ?`
      )
      .get(Number(res.lastInsertRowid)) as unknown as ServiceItem;

    return NextResponse.json({ service: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/services error:", error);
    return NextResponse.json(
      { error: "Unable to create service." },
      { status: 500 }
    );
  }
}
