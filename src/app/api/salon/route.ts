import { NextResponse } from "next/server";
import { fetchPublicSalonData } from "@/lib/salon-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await fetchPublicSalonData();
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/salon error:", error);
    return NextResponse.json(
      { error: "Unable to load salon information." },
      { status: 500 }
    );
  }
}
