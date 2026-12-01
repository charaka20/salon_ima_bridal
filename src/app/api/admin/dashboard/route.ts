import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { fetchAdminDashboard } from "@/lib/salon-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const data = await fetchAdminDashboard();
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/admin/dashboard error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to load dashboard data.",
      },
      { status: 500 }
    );
  }
}
