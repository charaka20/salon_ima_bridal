import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import type { GalleryImageRecord } from "@/lib/types";

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const contentType = request.headers.get("content-type") || "";
    let title = "";
    let category = "Bridal";
    let altText = "";
    let imageUrl = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      title = sanitizeText(formData.get("title"), 120);
      category = sanitizeText(formData.get("category"), 60) || "Bridal";
      altText = sanitizeText(formData.get("alt_text"), 240);
      const urlField = sanitizeText(formData.get("image_url"), 400);
      const file = formData.get("file");

      if (file instanceof File && file.size > 0) {
        if (file.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            { error: "Image file must be 5 MB or smaller." },
            { status: 400 }
          );
        }
        const ext = path.extname(file.name).toLowerCase() || ".jpg";
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          return NextResponse.json(
            { error: "Only JPG, PNG, WebP, or AVIF images are supported." },
            { status: 400 }
          );
        }

        const uploadsDir = path.join(process.cwd(), "data", "uploads");
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }

        const safeFileName = `gallery-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
        const buffer = Buffer.from(await file.arrayBuffer());
        fs.writeFileSync(path.join(uploadsDir, safeFileName), buffer);
        imageUrl = `/api/uploads/${safeFileName}`;
      } else if (urlField) {
        imageUrl = urlField;
      }
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      title = sanitizeText(body.title, 120);
      category = sanitizeText(body.category, 60) || "Bridal";
      altText = sanitizeText(body.alt_text, 240);
      imageUrl = sanitizeText(body.image_url, 400);
    }

    if (title.length < 2) {
      return NextResponse.json(
        { error: "Please provide a photo title." },
        { status: 400 }
      );
    }
    if (!imageUrl || (!imageUrl.startsWith("/") && !imageUrl.startsWith("https://") && !imageUrl.startsWith("http://"))) {
      return NextResponse.json(
        { error: "Please upload an image file or provide a valid image URL." },
        { status: 400 }
      );
    }

    const db = getDb();
    const maxSort = db
      .prepare("SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM gallery_images")
      .get() as { max_sort: number };

    const res = db
      .prepare(
        "INSERT INTO gallery_images (title, category, image_url, alt_text, sort_order) VALUES (?, ?, ?, ?, ?)"
      )
      .run(
        title,
        category,
        imageUrl,
        altText || `${title} — Salon Ima & Bridal`,
        maxSort.max_sort + 1
      );

    const record = db
      .prepare("SELECT * FROM gallery_images WHERE id = ?")
      .get(Number(res.lastInsertRowid)) as unknown as GalleryImageRecord;

    return NextResponse.json({ image: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/gallery error:", error);
    return NextResponse.json(
      { error: "Unable to add portfolio photo." },
      { status: 500 }
    );
  }
}
