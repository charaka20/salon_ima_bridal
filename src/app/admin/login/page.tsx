"use client";

import { Lock, LogIn, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Unable to reach server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbf8f4] px-4 py-12">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#ead9d6] bg-white shadow-xl">
        <div className="bg-[#f8eceb] px-8 py-8 text-center">
          <div className="mx-auto h-20 w-20 overflow-hidden rounded-full border-2 border-[#c79a4b]/60 bg-white p-1 shadow">
            <img
              src="/images/salon-logo.jpg"
              alt="Salon Ima & Bridal"
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#5b3034]">
            <Lock className="h-3 w-3 text-[#c79a4b]" />
            Private Owner Portal
          </span>
          <h1 className="font-display mt-3 text-3xl font-semibold text-[#5b3034]">
            Salon Ima &amp; Bridal
          </h1>
          <p className="mt-1 text-xs text-[#7a6a67]">
            Sign in to manage appointments, bridal enquiries, pricing &amp; availability
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4 p-8">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
              Owner Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="imalka@salonima.lk"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#c47b7e] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#5b3034] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? "Signing In..." : "Sign In to Dashboard"}
          </button>

          <div className="rounded-xl border border-[#ead9d6] bg-[#fbf8f4] p-3 text-[11px] text-[#7a6a67]">
            <Sparkles className="mr-1 inline h-3.5 w-3.5 text-[#c79a4b]" />
            Protected owner access only. Public registration is disabled.
          </div>

          <div className="pt-2 text-center">
            <a
              href="/"
              className="text-xs font-medium text-[#c47b7e] hover:text-[#5b3034]"
            >
              ← Return to Public Salon Website
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
