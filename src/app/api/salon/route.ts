import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getPublicSalonData } from "@/lib/salon-queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const data = getPublicSalonData(db);
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/salon error:", error);
    return NextResponse.json(
      { error: "Unable to load salon information." },
      { status: 500 }
    );
  }
}
