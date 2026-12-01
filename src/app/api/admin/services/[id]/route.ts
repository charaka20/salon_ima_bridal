import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import type { ServiceItem } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const serviceId = Number(id);
    if (!Number.isInteger(serviceId) || serviceId <= 0) {
      return NextResponse.json({ error: "Invalid service ID." }, { status: 400 });
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM services WHERE id = ?")
      .get(serviceId) as unknown as ServiceItem | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Service not found." }, { status: 404 });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const name =
      typeof body.name === "string" ? sanitizeText(body.name, 120) : existing.name;
    const description =
      typeof body.description === "string"
        ? sanitizeText(body.description, 400)
        : existing.description;
    const categoryId =
      body.category_id !== undefined ? Number(body.category_id) : existing.category_id;
    const durationMinutes =
      body.duration_minutes !== undefined
        ? Number(body.duration_minutes)
        : existing.duration_minutes;
    const isConsultation =
      body.is_consultation !== undefined
        ? body.is_consultation
          ? 1
          : 0
        : existing.is_consultation;
    const isAvailable =
      body.is_available !== undefined
        ? body.is_available
          ? 1
          : 0
        : existing.is_available;

    let priceLkr: number | null = existing.price_lkr;
    if (isConsultation) {
      priceLkr = null;
    } else if (body.price_lkr !== undefined) {
      priceLkr =
        body.price_lkr === null || body.price_lkr === ""
          ? null
          : Number(body.price_lkr);
    }

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Service name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
      return NextResponse.json(
        { error: "Duration must be a positive integer." },
        { status: 400 }
      );
    }
    if (!isConsultation && (priceLkr === null || !Number.isFinite(priceLkr) || priceLkr < 0)) {
      return NextResponse.json(
        { error: "Valid LKR price is required." },
        { status: 400 }
      );
    }

    db.prepare(
      `UPDATE services
       SET category_id = ?, name = ?, description = ?, duration_minutes = ?,
           price_lkr = ?, is_consultation = ?, is_available = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      categoryId,
      name,
      description,
      durationMinutes,
      priceLkr,
      isConsultation,
      isAvailable,
      serviceId
    );

    const updated = db
      .prepare(
        `SELECT s.*, c.slug AS category_slug, c.name AS category_name
         FROM services s
         JOIN service_categories c ON c.id = s.category_id
         WHERE s.id = ?`
      )
      .get(serviceId) as unknown as ServiceItem;

    return NextResponse.json({ service: updated });
  } catch (error) {
    console.error("PATCH /api/admin/services/[id] error:", error);
    return NextResponse.json(
      { error: "Unable to update service." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const serviceId = Number(id);
    if (!Number.isInteger(serviceId) || serviceId <= 0) {
      return NextResponse.json({ error: "Invalid service ID." }, { status: 400 });
    }

    const db = getDb();
    const res = db.prepare("DELETE FROM services WHERE id = ?").run(serviceId);
    if (res.changes === 0) {
      return NextResponse.json({ error: "Service not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/admin/services/[id] error:", error);
    return NextResponse.json(
      { error: "Unable to delete service." },
      { status: 500 }
    );
  }
}
