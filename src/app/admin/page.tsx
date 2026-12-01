import { redirect } from "next/navigation";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { fetchAdminDashboard } from "@/lib/salon-service";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  try {
    const initialData = await fetchAdminDashboard();
    return <AdminDashboardClient initialData={initialData} admin={admin} />;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to load admin dashboard.";

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf8f4] px-4">
        <div className="max-w-lg rounded-3xl border border-[#ead9d6] bg-white p-8 shadow-lg">
          <h1 className="font-display text-3xl font-semibold text-[#5b3034]">
            Supabase Admin Setup Required
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#4b403e]">
            {message}
          </p>
          <div className="mt-5 rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-4 text-xs leading-relaxed text-[#7a6a67]">
            <p className="font-semibold text-[#5b3034]">
              To enable the Owner Admin Dashboard on Vercel:
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-4">
              <li>
                Run <code>supabase/schema.sql</code> in your Supabase SQL Editor.
              </li>
              <li>
                In Supabase Dashboard → <strong>Project Settings → API Keys</strong>, copy your <strong>Secret key</strong> (or <code>service_role</code> key).
              </li>
              <li>
                Add <code>SUPABASE_SERVICE_ROLE_KEY</code> to Vercel Environment Variables (and <code>.env.local</code>) and redeploy.
              </li>
            </ol>
          </div>
          <a
            href="/"
            className="mt-6 inline-block rounded-full bg-[#c47b7e] px-6 py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
          >
            ← Back to Website
          </a>
        </div>
      </div>
    );
  }
}
