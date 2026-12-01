import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { adminDeleteBlockedSlot } from "@/lib/salon-service";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const recordId = Number(id);
  if (!Number.isInteger(recordId) || recordId <= 0) {
    return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
  }

  const ok = await adminDeleteBlockedSlot(recordId);
  if (!ok) {
    return NextResponse.json({ error: "Blocked slot not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
