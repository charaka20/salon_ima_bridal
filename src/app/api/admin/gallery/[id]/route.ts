import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import type { GalleryImageRecord } from "@/lib/types";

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

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM gallery_images WHERE id = ?")
    .get(imageId) as unknown as GalleryImageRecord | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }

  db.prepare("DELETE FROM gallery_images WHERE id = ?").run(imageId);

  if (existing.image_url.startsWith("/api/uploads/")) {
    const fileName = path.basename(existing.image_url);
    const localPath = path.join(process.cwd(), "data", "uploads", fileName);
    if (fs.existsSync(localPath)) {
      fs.unlinkSync(localPath);
    }
  }

  return NextResponse.json({ ok: true });
}
