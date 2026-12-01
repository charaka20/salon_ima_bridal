import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { adminDeleteGalleryImage } from "@/lib/salon-service";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const imageId = Number(id);
  if (!Number.isInteger(imageId) || imageId <= 0) {
    return NextResponse.json({ error: "Invalid image ID." }, { status: 400 });
  }

  const ok = await adminDeleteGalleryImage(imageId);
  if (!ok) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
