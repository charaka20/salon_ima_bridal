import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";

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

  const db = getDb();
  const res = db.prepare("DELETE FROM blocked_dates WHERE id = ?").run(recordId);
  if (res.changes === 0) {
    return NextResponse.json({ error: "Blocked date not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
