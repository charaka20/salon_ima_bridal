import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminDeleteService, adminUpdateService } from "@/lib/salon-service";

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

    const body = (await request.json()) as Record<string, unknown>;
    const patch: Parameters<typeof adminUpdateService>[1] = {};

    if (typeof body.name === "string") {
      const name = sanitizeText(body.name, 120);
      if (name.length < 2) {
        return NextResponse.json(
          { error: "Service name must be at least 2 characters." },
          { status: 400 }
        );
      }
      patch.name = name;
    }
    if (typeof body.description === "string") {
      patch.description = sanitizeText(body.description, 400);
    }
    if (body.category_id !== undefined) {
      patch.category_id = Number(body.category_id);
    }
    if (body.duration_minutes !== undefined) {
      const dur = Number(body.duration_minutes);
      if (!Number.isInteger(dur) || dur <= 0) {
        return NextResponse.json(
          { error: "Duration must be a positive integer." },
          { status: 400 }
        );
      }
      patch.duration_minutes = dur;
    }
    if (body.is_consultation !== undefined) {
      patch.is_consultation = Boolean(body.is_consultation);
    }
    if (body.is_available !== undefined) {
      patch.is_available = Boolean(body.is_available);
    }
    if (body.price_lkr !== undefined) {
      patch.price_lkr =
        body.price_lkr === null || body.price_lkr === ""
          ? null
          : Number(body.price_lkr);
    }

    const updated = await adminUpdateService(serviceId, patch);
    if (!updated) {
      return NextResponse.json({ error: "Service not found." }, { status: 404 });
    }

    return NextResponse.json({ service: updated });
  } catch (error) {
    console.error("PATCH /api/admin/services/[id] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to update service.",
      },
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

    const ok = await adminDeleteService(serviceId);
    if (!ok) {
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
