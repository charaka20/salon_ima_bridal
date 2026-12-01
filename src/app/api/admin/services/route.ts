import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminCreateService } from "@/lib/salon-service";

export async function POST(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const categoryId = Number(body.category_id);
    const name = sanitizeText(body.name, 120);
    const description = sanitizeText(body.description, 400);
    const durationMinutes = Number(body.duration_minutes);
    const isConsultation = Boolean(body.is_consultation);
    const isAvailable =
      body.is_available === false || body.is_available === 0 ? false : true;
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
    if (
      !isConsultation &&
      (priceLkr === null || !Number.isFinite(priceLkr) || priceLkr < 0)
    ) {
      return NextResponse.json(
        {
          error:
            "Please provide a valid LKR price for non-consultation services.",
        },
        { status: 400 }
      );
    }

    const created = await adminCreateService({
      category_id: categoryId,
      name,
      description,
      duration_minutes: durationMinutes,
      price_lkr: priceLkr,
      is_consultation: isConsultation,
      is_available: isAvailable,
    });

    return NextResponse.json({ service: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/services error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to create service.",
      },
      { status: 500 }
    );
  }
}
