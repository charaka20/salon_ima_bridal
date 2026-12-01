import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminAddGalleryImage } from "@/lib/salon-service";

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
    let uploadFile: File | null = null;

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
        uploadFile = file;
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
    if (
      !uploadFile &&
      (!imageUrl ||
        (!imageUrl.startsWith("/") &&
          !imageUrl.startsWith("https://") &&
          !imageUrl.startsWith("http://")))
    ) {
      return NextResponse.json(
        { error: "Please upload an image file or provide a valid image URL." },
        { status: 400 }
      );
    }

    const record = await adminAddGalleryImage({
      title,
      category,
      alt_text: altText || `${title} — Salon Ima & Bridal`,
      image_url: imageUrl,
      file: uploadFile,
    });

    return NextResponse.json({ image: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/gallery error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to add portfolio photo.",
      },
      { status: 500 }
    );
  }
}
