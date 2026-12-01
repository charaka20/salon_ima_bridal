import { redirect } from "next/navigation";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAdminDashboardData } from "@/lib/salon-queries";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  const db = getDb();
  const initialData = getAdminDashboardData(db);

  return <AdminDashboardClient initialData={initialData} admin={admin} />;
}
