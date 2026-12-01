"use client";

import {
  Bell,
  Calendar,
  CalendarOff,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { AdminSessionPayload } from "@/lib/auth";
import type { AdminDashboardData } from "@/lib/salon-queries";
import { formatDuration, formatLkr, formatTime12h } from "@/lib/timezone";
import type {
  AppointmentRecord,
  BridalConsultationStatus,
  BusinessHourRecord,
  ServiceItem,
} from "@/lib/types";
import {
  buildBridalConsultationWhatsAppUrl,
  buildCustomerStatusWhatsAppUrl,
} from "@/lib/whatsapp";
import { AdminCalendarView } from "./AdminCalendarView";

type TabKey =
  | "overview"
  | "appointments"
  | "bridal"
  | "calendar"
  | "services"
  | "availability"
  | "customers"
  | "gallery"
  | "reviews"
  | "offers"
  | "settings";

interface AdminDashboardClientProps {
  initialData: AdminDashboardData;
  admin: AdminSessionPayload;
}

const STATUS_BADGE: Record<string, string> = {
  pending: "border-amber-200 bg-amber-100 text-amber-800",
  confirmed: "border-emerald-200 bg-emerald-100 text-emerald-800",
  completed: "border-sky-200 bg-sky-100 text-sky-800",
  declined: "border-rose-200 bg-rose-100 text-rose-800",
  cancelled: "border-stone-200 bg-stone-100 text-stone-700",
  expired: "border-orange-200 bg-orange-100 text-orange-800",
  contacted: "border-indigo-200 bg-indigo-100 text-indigo-800",
};

export function AdminDashboardClient({
  initialData,
  admin,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [data, setData] = useState<AdminDashboardData>(initialData);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(
    null
  );

  // Appointments filters & note/reschedule modals
  const [apptStatusFilter, setApptStatusFilter] = useState<string>("all");
  const [apptSearch, setApptSearch] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [rescheduleTarget, setRescheduleTarget] =
    useState<AppointmentRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleSlots, setRescheduleSlots] = useState<
    Array<{ start_time: string; end_time: string; available: boolean; reason?: string }>
  >([]);
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);

  // Bridal notes
  const [bridalNoteDrafts, setBridalNoteDrafts] = useState<
    Record<string, string>
  >({});

  // Services form
  const [editingService, setEditingService] = useState<ServiceItem | null>(
    null
  );
  const [svcCategoryId, setSvcCategoryId] = useState<number>(
    initialData.categories[0]?.id || 1
  );
  const [svcName, setSvcName] = useState("");
  const [svcDesc, setSvcDesc] = useState("");
  const [svcDuration, setSvcDuration] = useState("60");
  const [svcPrice, setSvcPrice] = useState("2500");
  const [svcConsultation, setSvcConsultation] = useState(false);

  // Availability forms
  const [hoursDraft, setHoursDraft] = useState<BusinessHourRecord[]>(
    initialData.businessHours
  );
  const [newBlockedDate, setNewBlockedDate] = useState("");
  const [newBlockedDateReason, setNewBlockedDateReason] = useState(
    "Salon Closed / Holiday"
  );
  const [slotDate, setSlotDate] = useState(initialData.colomboToday);
  const [slotStart, setSlotStart] = useState("13:00");
  const [slotEnd, setSlotEnd] = useState("14:00");
  const [slotReason, setSlotReason] = useState("Owner Break / Personal");

  // Customers search & expanded
  const [customerSearch, setCustomerSearch] = useState("");
  const [expandedCustomerMobile, setExpandedCustomerMobile] = useState<
    string | null
  >(null);

  // Gallery form
  const [galTitle, setGalTitle] = useState("");
  const [galCategory, setGalCategory] = useState("Bridal");
  const [galUrl, setGalUrl] = useState("");
  const [galAlt, setGalAlt] = useState("");
  const [galFile, setGalFile] = useState<File | null>(null);

  // Testimonials form
  const [revName, setRevName] = useState("");
  const [revTag, setRevTag] = useState("");
  const [revRating, setRevRating] = useState("5");
  const [revQuote, setRevQuote] = useState("");

  // Offers form
  const [offTitle, setOffTitle] = useState("");
  const [offSubtitle, setOffSubtitle] = useState("");
  const [offOrigPrice, setOffOrigPrice] = useState("");
  const [offDealPrice, setOffDealPrice] = useState("");
  const [offBadge, setOffBadge] = useState("Special Offer");
  const [offBenefits, setOffBenefits] = useState("");
  const [offImage, setOffImage] = useState("/images/offer-facial.jpg");

  // Settings form
  const [settingsDraft, setSettingsDraft] = useState(initialData.settings);

  function showToast(type: "ok" | "err", msg: string) {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }

  async function refreshDashboard() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/dashboard");
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const next = (await res.json()) as AdminDashboardData;
      setData(next);
      setHoursDraft(next.businessHours);
      setSettingsDraft(next.settings);
    } catch {
      showToast("err", "Failed to refresh dashboard data.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  async function handleAppointmentAction(
    appointmentId: string | number,
    action: "confirm" | "decline" | "cancel" | "complete" | "update_note",
    extra?: { internal_note?: string }
  ) {
    try {
      const res = await fetch(`/api/admin/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Action failed.");
        return;
      }
      showToast("ok", `Appointment updated (${action}).`);
      await refreshDashboard();
    } catch {
      showToast("err", "Network error updating appointment.");
    }
  }

  async function openRescheduleModal(appt: AppointmentRecord) {
    setRescheduleTarget(appt);
    setRescheduleDate(appt.appointment_date);
    setRescheduleTime("");
    await loadRescheduleSlots(appt.appointment_date, appt.total_duration_minutes, appt.id);
  }

  async function loadRescheduleSlots(
    dateStr: string,
    duration: number,
    excludeId: string | number
  ) {
    setLoadingRescheduleSlots(true);
    try {
      const res = await fetch(
        `/api/availability?date=${encodeURIComponent(dateStr)}&duration=${duration}&excludeId=${excludeId}`
      );
      const json = await res.json();
      setRescheduleSlots(json.slots || []);
    } catch {
      setRescheduleSlots([]);
    } finally {
      setLoadingRescheduleSlots(false);
    }
  }

  async function submitReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate || !rescheduleTime) return;
    try {
      const res = await fetch(`/api/admin/appointments/${rescheduleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reschedule",
          appointment_date: rescheduleDate,
          start_time: rescheduleTime,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Reschedule failed.");
        return;
      }
      setRescheduleTarget(null);
      showToast("ok", "Appointment rescheduled and confirmed.");
      await refreshDashboard();
    } catch {
      showToast("err", "Network error rescheduling appointment.");
    }
  }

  async function handleConsultationUpdate(
    id: string | number,
    status: BridalConsultationStatus,
    internalNote?: string
  ) {
    try {
      const res = await fetch(`/api/admin/consultations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, internal_note: internalNote }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Unable to update consultation.");
        return;
      }
      showToast("ok", "Bridal consultation updated.");
      await refreshDashboard();
    } catch {
      showToast("err", "Network error updating consultation.");
    }
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        category_id: svcCategoryId,
        name: svcName,
        description: svcDesc,
        duration_minutes: Number(svcDuration),
        price_lkr: svcConsultation ? null : Number(svcPrice),
        is_consultation: svcConsultation,
      };
      const url = editingService
        ? `/api/admin/services/${editingService.id}`
        : "/api/admin/services";
      const method = editingService ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Unable to save service.");
        return;
      }
      setEditingService(null);
      setSvcName("");
      setSvcDesc("");
      setSvcDuration("60");
      setSvcPrice("2500");
      setSvcConsultation(false);
      showToast("ok", editingService ? "Service updated." : "Service added.");
      await refreshDashboard();
    } catch {
      showToast("err", "Error saving service.");
    }
  }

  async function toggleServiceAvailability(svc: ServiceItem) {
    const res = await fetch(`/api/admin/services/${svc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: !svc.is_available }),
    });
    if (res.ok) {
      showToast(
        "ok",
        `"${svc.name}" marked ${svc.is_available ? "unavailable" : "available"}.`
      );
      await refreshDashboard();
    }
  }

  async function deleteService(svc: ServiceItem) {
    const res = await fetch(`/api/admin/services/${svc.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("ok", `Removed "${svc.name}".`);
      await refreshDashboard();
    }
  }

  async function saveBusinessHours(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/business-hours", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hours: hoursDraft }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast("err", json.error || "Unable to save business hours.");
      return;
    }
    showToast("ok", "Business hours saved.");
    await refreshDashboard();
  }

  async function addBlockedDate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/blocked-dates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        blocked_date: newBlockedDate,
        reason: newBlockedDateReason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast("err", json.error || "Unable to block date.");
      return;
    }
    setNewBlockedDate("");
    showToast("ok", "Holiday / closed date added.");
    await refreshDashboard();
  }

  async function removeBlockedDate(id: number) {
    const res = await fetch(`/api/admin/blocked-dates/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("ok", "Blocked date removed.");
      await refreshDashboard();
    }
  }

  async function addBlockedSlot(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/blocked-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slot_date: slotDate,
        start_time: slotStart,
        end_time: slotEnd,
        reason: slotReason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast("err", json.error || "Unable to block time slot.");
      return;
    }
    showToast("ok", "Time slot blocked.");
    await refreshDashboard();
  }

  async function removeBlockedSlot(id: number) {
    const res = await fetch(`/api/admin/blocked-slots/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("ok", "Blocked slot removed.");
      await refreshDashboard();
    }
  }

  async function handleAddGallery(e: React.FormEvent) {
    e.preventDefault();
    const formData = new FormData();
    formData.append("title", galTitle);
    formData.append("category", galCategory);
    formData.append("alt_text", galAlt);
    if (galFile) {
      formData.append("file", galFile);
    } else {
      formData.append("image_url", galUrl);
    }

    const res = await fetch("/api/admin/gallery", {
      method: "POST",
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) {
      showToast("err", json.error || "Unable to add gallery image.");
      return;
    }
    setGalTitle("");
    setGalUrl("");
    setGalAlt("");
    setGalFile(null);
    showToast("ok", "Portfolio photo added.");
    await refreshDashboard();
  }

  async function deleteGalleryImage(id: number) {
    const res = await fetch(`/api/admin/gallery/${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("ok", "Photo removed.");
      await refreshDashboard();
    }
  }

  async function handleAddTestimonial(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/testimonials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: revName,
        service_tag: revTag,
        rating: Number(revRating),
        quote: revQuote,
        is_featured: 1,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast("err", json.error || "Unable to add review.");
      return;
    }
    setRevName("");
    setRevTag("");
    setRevQuote("");
    showToast("ok", "Review published.");
    await refreshDashboard();
  }

  async function toggleTestimonialFeatured(id: number, current: number) {
    const res = await fetch(`/api/admin/testimonials/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_featured: !current }),
    });
    if (res.ok) {
      await refreshDashboard();
    }
  }

  async function deleteTestimonial(id: number) {
    const res = await fetch(`/api/admin/testimonials/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("ok", "Review deleted.");
      await refreshDashboard();
    }
  }

  async function handleAddOffer(e: React.FormEvent) {
    e.preventDefault();
    const benefits = offBenefits
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/admin/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: offTitle,
        subtitle: offSubtitle,
        original_price_lkr: offOrigPrice ? Number(offOrigPrice) : null,
        offer_price_lkr: offDealPrice ? Number(offDealPrice) : null,
        badge_text: offBadge,
        benefits,
        image_url: offImage || null,
        is_active: 1,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast("err", json.error || "Unable to create offer.");
      return;
    }
    setOffTitle("");
    setOffSubtitle("");
    setOffOrigPrice("");
    setOffDealPrice("");
    setOffBenefits("");
    showToast("ok", "Special offer created.");
    await refreshDashboard();
  }

  async function toggleOfferActive(id: number, current: number) {
    const res = await fetch(`/api/admin/offers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !current }),
    });
    if (res.ok) {
      await refreshDashboard();
    }
  }

  async function deleteOffer(id: number) {
    const res = await fetch(`/api/admin/offers/${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("ok", "Offer removed.");
      await refreshDashboard();
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settingsDraft),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast("err", json.error || "Unable to save settings.");
      return;
    }
    showToast("ok", "Salon settings updated.");
    await refreshDashboard();
  }

  const filteredAppointments = useMemo(() => {
    return data.appointments.filter((a) => {
      if (apptStatusFilter !== "all" && a.status !== apptStatusFilter) {
        return false;
      }
      if (apptSearch.trim()) {
        const q = apptSearch.toLowerCase();
        return (
          a.booking_ref.toLowerCase().includes(q) ||
          a.customer_name.toLowerCase().includes(q) ||
          a.customer_mobile.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data.appointments, apptStatusFilter, apptSearch]);

  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return data.customers;
    const q = customerSearch.toLowerCase();
    return data.customers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.whatsapp.toLowerCase().includes(q)
    );
  }, [data.customers, customerSearch]);

  const pendingAppointments = useMemo(
    () => data.appointments.filter((a) => a.status === "pending"),
    [data.appointments]
  );

  const upcomingConfirmed = useMemo(
    () =>
      data.appointments
        .filter(
          (a) =>
            a.status === "confirmed" && a.appointment_date >= data.colomboToday
        )
        .sort((a, b) =>
          `${a.appointment_date}${a.start_time}`.localeCompare(
            `${b.appointment_date}${b.start_time}`
          )
        ),
    [data.appointments, data.colomboToday]
  );

  const NAV_ITEMS: Array<{
    key: TabKey;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    {
      key: "appointments",
      label: "Appointments",
      icon: Clock,
      badge: data.stats.pendingCount || undefined,
    },
    {
      key: "bridal",
      label: "Bridal Enquiries",
      icon: Crown,
      badge: data.stats.pendingConsultationsCount || undefined,
    },
    { key: "calendar", label: "Calendar", icon: Calendar },
    { key: "services", label: "Services & Pricing", icon: Scissors },
    { key: "availability", label: "Availability & Hours", icon: CalendarOff },
    { key: "customers", label: "Customers", icon: Users },
    { key: "gallery", label: "Gallery", icon: ImageIcon },
    { key: "reviews", label: "Reviews", icon: Star },
    { key: "offers", label: "Special Offers", icon: Tag },
    { key: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="flex min-h-screen bg-[#fbf8f4] text-[#4b403e]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-[#ead9d6] bg-white transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#ead9d6] px-5 py-5">
          <div className="flex items-center gap-3">
            <img
              src="/images/salon-logo.jpg"
              alt="Salon Ima & Bridal"
              className="h-10 w-10 rounded-full border border-[#c79a4b]/60 object-cover"
            />
            <div>
              <p className="font-display text-lg font-semibold text-[#5b3034]">
                Salon Ima
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#c79a4b]">
                Owner Console
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-[#7a6a67] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition ${
                  active
                    ? "bg-[#5b3034] text-white shadow-2xs"
                    : "text-[#4b403e] hover:bg-[#f8eceb] hover:text-[#5b3034]"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-[#c47b7e] text-white"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#ead9d6] p-4">
          <div className="mb-3 rounded-xl bg-[#fbf8f4] p-3 text-xs">
            <p className="font-semibold text-[#5b3034]">{admin.name}</p>
            <p className="truncate text-[11px] text-[#7a6a67]">{admin.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#ead9d6] py-2 text-xs font-medium text-[#5b3034] hover:bg-[#f8eceb]"
            >
              View Site
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#ead9d6] bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-[#ead9d6] p-2 text-[#5b3034] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-2xl font-semibold capitalize text-[#5b3034]">
                {NAV_ITEMS.find((n) => n.key === activeTab)?.label}
              </h1>
              <p className="text-[11px] text-[#7a6a67]">
                Asia/Colombo Today: {data.colomboToday}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {data.stats.pendingCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("appointments");
                  setApptStatusFilter("pending");
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-800"
              >
                <Bell className="h-3.5 w-3.5" />
                {data.stats.pendingCount} Pending Hold
                {data.stats.pendingCount > 1 ? "s" : ""}
              </button>
            )}
            <button
              type="button"
              onClick={refreshDashboard}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ead9d6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#5b3034] hover:bg-[#f8eceb]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </header>

        {toast && (
          <div
            className={`mx-6 mt-4 flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium shadow-sm ${
              toast.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{toast.msg}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {/* OVERVIEW MODULE */}
          {activeTab === "overview" && (
            <div className="space-y-8">
              {/* KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs">
                  <span className="text-xs text-[#7a6a67]">
                    Pending Approvals
                  </span>
                  <p className="font-display mt-1 text-4xl font-semibold text-amber-700">
                    {data.stats.pendingCount}
                  </p>
                  <p className="mt-1 text-[11px] text-[#7a6a67]">
                    Auto-held for {data.settings.pending_hold_minutes || 30} min
                  </p>
                </div>

                <div className="rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs">
                  <span className="text-xs text-[#7a6a67]">
                    Confirmed Upcoming
                  </span>
                  <p className="font-display mt-1 text-4xl font-semibold text-emerald-700">
                    {data.stats.confirmedUpcomingCount}
                  </p>
                  <p className="mt-1 text-[11px] text-[#7a6a67]">
                    {data.stats.todayAppointmentsCount} scheduled today
                  </p>
                </div>

                <div className="rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs">
                  <span className="text-xs text-[#7a6a67]">
                    Bridal Enquiries
                  </span>
                  <p className="font-display mt-1 text-4xl font-semibold text-[#c47b7e]">
                    {data.stats.pendingConsultationsCount}
                  </p>
                  <p className="mt-1 text-[11px] text-[#7a6a67]">
                    Awaiting consultation follow-up
                  </p>
                </div>

                <div className="rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs">
                  <span className="text-xs text-[#7a6a67]">
                    Confirmed + Completed Value
                  </span>
                  <p className="font-display mt-1 text-3xl font-semibold text-[#5b3034]">
                    {formatLkr(data.stats.estimatedRevenueLkr)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#7a6a67]">
                    Across {data.stats.totalCustomers} registered guests
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {/* Pending Action Queue */}
                <div className="rounded-2xl border border-[#ead9d6] bg-white p-6 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-[#ead9d6] pb-3">
                    <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                      Pending Booking Requests
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("appointments");
                        setApptStatusFilter("pending");
                      }}
                      className="text-xs font-medium text-[#c47b7e] hover:underline"
                    >
                      View all →
                    </button>
                  </div>

                  {pendingAppointments.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#7a6a67]">
                      All caught up! No pending booking holds right now.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {pendingAppointments.slice(0, 5).map((appt) => (
                        <div
                          key={appt.id}
                          className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-xs"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[#5b3034]">
                                {appt.customer_name} ({appt.booking_ref})
                              </p>
                              <p className="text-[#7a6a67]">
                                {appt.appointment_date} ·{" "}
                                {formatTime12h(appt.start_time)} –{" "}
                                {formatTime12h(appt.end_time)}
                              </p>
                              <p className="mt-1 text-[#4b403e]">
                                {appt.services
                                  .map((s) => s.service_name_snapshot)
                                  .join(", ")}
                              </p>
                            </div>
                            <span className="font-semibold text-[#5b3034]">
                              {formatLkr(appt.total_estimated_lkr)}
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleAppointmentAction(appt.id, "confirm")
                              }
                              className="rounded-full bg-emerald-600 px-3.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAppointmentAction(appt.id, "decline")
                              }
                              className="rounded-full bg-rose-600 px-3.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700"
                            >
                              Decline
                            </button>
                            <a
                              href={buildCustomerStatusWhatsAppUrl("confirmed", {
                                booking_ref: appt.booking_ref,
                                customer_name: appt.customer_name,
                                customer_whatsapp: appt.customer_whatsapp,
                                appointment_date: appt.appointment_date,
                                start_time: appt.start_time,
                                total_estimated_lkr: appt.total_estimated_lkr,
                                services: appt.services.map(
                                  (s) => s.service_name_snapshot
                                ),
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3 py-1 text-[11px] font-medium text-white"
                            >
                              <MessageCircle className="h-3 w-3" />
                              WhatsApp
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Upcoming Confirmed */}
                <div className="rounded-2xl border border-[#ead9d6] bg-white p-6 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-[#ead9d6] pb-3">
                    <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                      Upcoming Confirmed Schedule
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("calendar")}
                      className="text-xs font-medium text-[#c47b7e] hover:underline"
                    >
                      Open Calendar →
                    </button>
                  </div>

                  {upcomingConfirmed.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#7a6a67]">
                      No upcoming confirmed appointments yet.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {upcomingConfirmed.slice(0, 6).map((appt) => (
                        <div
                          key={appt.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#ead9d6] bg-[#fbf8f4] p-3.5 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#5b3034]">
                              {appt.appointment_date} ·{" "}
                              {formatTime12h(appt.start_time)}
                            </p>
                            <p className="text-[#4b403e]">
                              {appt.customer_name} —{" "}
                              {appt.services
                                .map((s) => s.service_name_snapshot)
                                .join(", ")}
                            </p>
                          </div>
                          <span className="shrink-0 font-semibold text-[#5b3034]">
                            {formatLkr(appt.total_estimated_lkr)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* APPOINTMENTS MODULE */}
          {activeTab === "appointments" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ead9d6] bg-white p-4 shadow-2xs">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "all",
                    "pending",
                    "confirmed",
                    "completed",
                    "declined",
                    "cancelled",
                    "expired",
                  ].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setApptStatusFilter(st)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition ${
                        apptStatusFilter === st
                          ? "bg-[#5b3034] text-white"
                          : "border border-[#ead9d6] bg-[#fbf8f4] text-[#4b403e]"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="relative min-w-[230px]">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7a6a67]" />
                  <input
                    type="text"
                    placeholder="Search ref, name, or phone..."
                    value={apptSearch}
                    onChange={(e) => setApptSearch(e.target.value)}
                    className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] py-2 pl-9 pr-3 text-xs focus:border-[#c47b7e] focus:outline-none"
                  />
                </div>
              </div>

              {filteredAppointments.length === 0 ? (
                <div className="rounded-2xl border border-[#ead9d6] bg-white p-12 text-center text-sm text-[#7a6a67]">
                  No appointments match your filter.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredAppointments.map((appt) => {
                    const waInfo = {
                      booking_ref: appt.booking_ref,
                      customer_name: appt.customer_name,
                      customer_whatsapp: appt.customer_whatsapp,
                      appointment_date: appt.appointment_date,
                      start_time: appt.start_time,
                      total_estimated_lkr: appt.total_estimated_lkr,
                      services: appt.services.map(
                        (s) => s.service_name_snapshot
                      ),
                    };
                    const currentNote =
                      noteDrafts[String(appt.id)] ?? appt.internal_note ?? "";

                    return (
                      <div
                        key={appt.id}
                        className="rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ead9d6] pb-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-bold text-[#5b3034]">
                                {appt.booking_ref}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                                  STATUS_BADGE[appt.status] || ""
                                }`}
                              >
                                {appt.status}
                              </span>
                            </div>
                            <h3 className="mt-1 text-base font-semibold text-[#5b3034]">
                              {appt.customer_name}
                            </h3>
                            <p className="text-xs text-[#7a6a67]">
                              Mobile: {appt.customer_mobile} · WhatsApp:{" "}
                              {appt.customer_whatsapp}
                              {appt.customer_email
                                ? ` · ${appt.customer_email}`
                                : ""}
                            </p>
                          </div>

                          <div className="text-right text-xs">
                            <p className="font-semibold text-[#5b3034]">
                              {appt.appointment_date} ·{" "}
                              {formatTime12h(appt.start_time)} –{" "}
                              {formatTime12h(appt.end_time)}
                            </p>
                            <p className="text-[#7a6a67]">
                              Duration:{" "}
                              {formatDuration(appt.total_duration_minutes)}
                            </p>
                            <p className="font-display mt-1 text-xl font-semibold text-[#c47b7e]">
                              {formatLkr(appt.total_estimated_lkr)}
                            </p>
                          </div>
                        </div>

                        {/* Snapshots & Customer Note */}
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <div>
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7a6a67]">
                              Booked Services (Price Snapshot)
                            </span>
                            <ul className="mt-1.5 space-y-1 text-xs">
                              {appt.services.map((s) => (
                                <li
                                  key={s.id}
                                  className="flex justify-between rounded-lg bg-[#fbf8f4] px-3 py-1.5"
                                >
                                  <span>
                                    {s.service_name_snapshot} (
                                    {s.duration_minutes_snapshot} min)
                                  </span>
                                  <span className="font-medium text-[#5b3034]">
                                    {formatLkr(s.price_lkr_snapshot)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            {appt.customer_notes && (
                              <p className="mt-2 rounded-lg bg-[#fdf5f4] px-3 py-2 text-xs text-[#5b3034]">
                                <strong>Guest Note:</strong>{" "}
                                {appt.customer_notes}
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#7a6a67]">
                              Internal Owner Note (Private)
                            </label>
                            <div className="mt-1.5 flex gap-2">
                              <input
                                type="text"
                                value={currentNote}
                                onChange={(e) =>
                                  setNoteDrafts((prev) => ({
                                    ...prev,
                                    [String(appt.id)]: e.target.value,
                                  }))
                                }
                                placeholder="Add private note for this booking..."
                                className="flex-1 rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs focus:border-[#c47b7e] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleAppointmentAction(
                                    appt.id,
                                    "update_note",
                                    { internal_note: currentNote }
                                  )
                                }
                                className="rounded-xl border border-[#ead9d6] px-3 py-2 text-xs font-medium text-[#5b3034] hover:bg-[#f8eceb]"
                              >
                                Save Note
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Actions & WhatsApp Templates */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#ead9d6] pt-4">
                          <div className="flex flex-wrap gap-2">
                            {appt.status !== "confirmed" &&
                              appt.status !== "declined" &&
                              appt.status !== "cancelled" &&
                              appt.status !== "completed" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAppointmentAction(appt.id, "confirm")
                                  }
                                  className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                                >
                                  Confirm
                                </button>
                              )}
                            {appt.status === "pending" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAppointmentAction(appt.id, "decline")
                                }
                                className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                              >
                                Decline
                              </button>
                            )}
                            {(appt.status === "pending" ||
                              appt.status === "confirmed") && (
                              <button
                                type="button"
                                onClick={() => openRescheduleModal(appt)}
                                className="rounded-full border border-[#ead9d6] px-4 py-1.5 text-xs font-medium text-[#5b3034] hover:bg-[#f8eceb]"
                              >
                                Reschedule
                              </button>
                            )}
                            {appt.status === "confirmed" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAppointmentAction(appt.id, "complete")
                                }
                                className="rounded-full bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-700"
                              >
                                Mark Completed
                              </button>
                            )}
                            {(appt.status === "pending" ||
                              appt.status === "confirmed") && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAppointmentAction(appt.id, "cancel")
                                }
                                className="rounded-full border border-stone-300 px-4 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                              >
                                Cancel
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2 text-[11px]">
                            <a
                              href={buildCustomerStatusWhatsAppUrl(
                                appt.status === "declined"
                                  ? "declined"
                                  : "confirmed",
                                waInfo
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3 py-1.5 font-medium text-white hover:bg-[#1fb857]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              {appt.status === "declined"
                                ? "Send Decline Msg"
                                : "Send Confirmation"}
                            </a>
                            <a
                              href={buildCustomerStatusWhatsAppUrl(
                                "reminder",
                                waInfo
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-[#25D366]/50 px-3 py-1.5 font-medium text-[#1b8a44] hover:bg-emerald-50"
                            >
                              Reminder
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* BRIDAL CONSULTATIONS MODULE */}
          {activeTab === "bridal" && (
            <div className="space-y-4">
              {data.consultations.length === 0 ? (
                <div className="rounded-2xl border border-[#ead9d6] bg-white p-12 text-center text-sm text-[#7a6a67]">
                  No bridal consultation enquiries yet.
                </div>
              ) : (
                data.consultations.map((c) => {
                  const noteVal =
                    bridalNoteDrafts[String(c.id)] ?? c.internal_note ?? "";
                  const waReply = buildBridalConsultationWhatsAppUrl(
                    c.customer_whatsapp,
                    {
                      consultation_ref: c.consultation_ref,
                      customer_name: c.customer_name,
                      bridal_service_type: c.bridal_service_type,
                      wedding_date: c.wedding_date,
                      event_location: c.event_location,
                      preferred_consultation_date:
                        c.preferred_consultation_date,
                    },
                    "to_customer"
                  );

                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ead9d6] pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#5b3034]">
                              {c.consultation_ref}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                                STATUS_BADGE[c.status] || ""
                              }`}
                            >
                              {c.status}
                            </span>
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-[#5b3034]">
                            {c.customer_name} — {c.bridal_service_type}
                          </h3>
                          <p className="text-xs text-[#7a6a67]">
                            Mobile: {c.customer_mobile} · WhatsApp:{" "}
                            {c.customer_whatsapp}
                          </p>
                        </div>

                        <div className="text-right text-xs">
                          <p className="font-semibold text-[#5b3034]">
                            Wedding: {c.wedding_date}
                          </p>
                          <p className="text-[#7a6a67]">
                            Preferred Consult: {c.preferred_consultation_date}
                          </p>
                          <p className="text-[#c47b7e]">
                            Location: {c.event_location}
                          </p>
                        </div>
                      </div>

                      {c.notes && (
                        <p className="mt-3 rounded-xl bg-[#fbf8f4] px-3 py-2 text-xs text-[#4b403e]">
                          <strong>Bride&apos;s Notes:</strong> {c.notes}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              "pending",
                              "contacted",
                              "confirmed",
                              "declined",
                              "completed",
                            ] as BridalConsultationStatus[]
                          ).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                handleConsultationUpdate(c.id, st, noteVal)
                              }
                              className={`rounded-full px-3 py-1 text-[11px] font-medium capitalize transition ${
                                c.status === st
                                  ? "bg-[#5b3034] text-white"
                                  : "border border-[#ead9d6] bg-white text-[#4b403e] hover:bg-[#f8eceb]"
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-1 items-center justify-end gap-2">
                          <input
                            type="text"
                            placeholder="Internal note / quoted LKR..."
                            value={noteVal}
                            onChange={(e) =>
                              setBridalNoteDrafts((prev) => ({
                                ...prev,
                                [String(c.id)]: e.target.value,
                              }))
                            }
                            className="max-w-xs flex-1 rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-1.5 text-xs focus:border-[#c47b7e] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleConsultationUpdate(c.id, c.status, noteVal)
                            }
                            className="rounded-xl border border-[#ead9d6] px-3 py-1.5 text-xs font-medium text-[#5b3034]"
                          >
                            Save
                          </button>
                          <a
                            href={waReply}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3.5 py-1.5 text-xs font-medium text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Reply
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* CALENDAR MODULE */}
          {activeTab === "calendar" && (
            <AdminCalendarView
              appointments={data.appointments}
              blockedDates={data.blockedDates}
              blockedSlots={data.blockedSlots}
              colomboToday={data.colomboToday}
              onSelectAppointment={(appt) => {
                setApptSearch(appt.booking_ref);
                setApptStatusFilter("all");
                setActiveTab("appointments");
              }}
            />
          )}

          {/* SERVICES & PRICING MODULE */}
          {activeTab === "services" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <form
                  onSubmit={handleSaveService}
                  className="rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs space-y-3.5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                      {editingService ? "Edit Service" : "Add New Service"}
                    </h2>
                    {editingService && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingService(null);
                          setSvcName("");
                          setSvcDesc("");
                        }}
                        className="text-xs text-[#c47b7e]"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                      Category
                    </label>
                    <select
                      value={svcCategoryId}
                      onChange={(e) => setSvcCategoryId(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    >
                      {data.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                      Service Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={svcName}
                      onChange={(e) => setSvcName(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={svcDesc}
                      onChange={(e) => setSvcDesc(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        min={5}
                        required
                        value={svcDuration}
                        onChange={(e) => setSvcDuration(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                        Price (LKR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={svcConsultation}
                        required={!svcConsultation}
                        value={svcPrice}
                        onChange={(e) => setSvcPrice(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#4b403e]">
                    <input
                      type="checkbox"
                      checked={svcConsultation}
                      onChange={(e) => setSvcConsultation(e.target.checked)}
                      className="accent-[#c47b7e]"
                    />
                    Consultation-based pricing (Bridal)
                  </label>

                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#c47b7e] py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
                  >
                    <Plus className="h-4 w-4" />
                    {editingService ? "Save Changes" : "Add Service"}
                  </button>

                  <p className="text-[11px] text-[#7a6a67]">
                    <Sparkles className="mr-1 inline h-3 w-3 text-[#c79a4b]" />
                    Updating a price affects future bookings only. Existing
                    bookings keep their snapshot price.
                  </p>
                </form>
              </div>

              <div className="space-y-3 lg:col-span-8">
                {data.services.map((svc) => (
                  <div
                    key={svc.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ead9d6] bg-white p-4 shadow-2xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#f8eceb] px-2.5 py-0.5 text-[10px] font-semibold text-[#5b3034]">
                          {svc.category_name}
                        </span>
                        <span className="font-semibold text-[#5b3034]">
                          {svc.name}
                        </span>
                        {!svc.is_available && (
                          <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                            Unavailable
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#7a6a67]">
                        {svc.duration_minutes} min ·{" "}
                        <strong className="text-[#5b3034]">
                          {svc.is_consultation
                            ? "Consultation"
                            : formatLkr(svc.price_lkr)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleServiceAvailability(svc)}
                        className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                          svc.is_available
                            ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {svc.is_available ? "Available" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingService(svc);
                          setSvcCategoryId(svc.category_id);
                          setSvcName(svc.name);
                          setSvcDesc(svc.description);
                          setSvcDuration(String(svc.duration_minutes));
                          setSvcPrice(String(svc.price_lkr ?? ""));
                          setSvcConsultation(Boolean(svc.is_consultation));
                        }}
                        className="rounded-lg border border-[#ead9d6] p-1.5 text-[#5b3034] hover:bg-[#f8eceb]"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteService(svc)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AVAILABILITY & HOURS MODULE */}
          {activeTab === "availability" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={saveBusinessHours}
                className="rounded-2xl border border-[#ead9d6] bg-white p-6 shadow-2xs lg:col-span-7"
              >
                <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                  Weekly Operating Hours &amp; Breaks
                </h2>
                <div className="mt-4 space-y-3">
                  {hoursDraft.map((h, idx) => (
                    <div
                      key={h.day_of_week}
                      className="grid grid-cols-1 items-center gap-2 rounded-xl border border-[#ead9d6] bg-[#fbf8f4] p-3 text-xs sm:grid-cols-6"
                    >
                      <label className="flex items-center gap-2 font-semibold text-[#5b3034] sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={Boolean(h.is_open)}
                          onChange={(e) => {
                            const copy = [...hoursDraft];
                            copy[idx] = {
                              ...copy[idx],
                              is_open: e.target.checked ? 1 : 0,
                            };
                            setHoursDraft(copy);
                          }}
                          className="accent-[#c47b7e]"
                        />
                        {h.day_name}
                      </label>
                      <input
                        type="time"
                        disabled={!h.is_open}
                        value={h.open_time}
                        onChange={(e) => {
                          const copy = [...hoursDraft];
                          copy[idx] = { ...copy[idx], open_time: e.target.value };
                          setHoursDraft(copy);
                        }}
                        className="rounded-lg border border-[#ead9d6] bg-white px-2 py-1 disabled:opacity-50"
                      />
                      <input
                        type="time"
                        disabled={!h.is_open}
                        value={h.close_time}
                        onChange={(e) => {
                          const copy = [...hoursDraft];
                          copy[idx] = { ...copy[idx], close_time: e.target.value };
                          setHoursDraft(copy);
                        }}
                        className="rounded-lg border border-[#ead9d6] bg-white px-2 py-1 disabled:opacity-50"
                      />
                      <input
                        type="time"
                        disabled={!h.is_open}
                        placeholder="Break start"
                        value={h.break_start || ""}
                        onChange={(e) => {
                          const copy = [...hoursDraft];
                          copy[idx] = {
                            ...copy[idx],
                            break_start: e.target.value || null,
                          };
                          setHoursDraft(copy);
                        }}
                        title="Optional break start"
                        className="rounded-lg border border-[#ead9d6] bg-white px-2 py-1 disabled:opacity-50"
                      />
                      <input
                        type="time"
                        disabled={!h.is_open}
                        placeholder="Break end"
                        value={h.break_end || ""}
                        onChange={(e) => {
                          const copy = [...hoursDraft];
                          copy[idx] = {
                            ...copy[idx],
                            break_end: e.target.value || null,
                          };
                          setHoursDraft(copy);
                        }}
                        title="Optional break end"
                        className="rounded-lg border border-[#ead9d6] bg-white px-2 py-1 disabled:opacity-50"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  className="mt-5 rounded-full bg-[#c47b7e] px-6 py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
                >
                  Save Business Hours
                </button>
              </form>

              <div className="space-y-6 lg:col-span-5">
                {/* Blocked Dates */}
                <div className="rounded-2xl border border-[#ead9d6] bg-white p-6 shadow-2xs">
                  <h3 className="font-display text-xl font-semibold text-[#5b3034]">
                    Block Holidays / Closed Dates
                  </h3>
                  <form onSubmit={addBlockedDate} className="mt-3 space-y-2.5">
                    <input
                      type="date"
                      required
                      value={newBlockedDate}
                      onChange={(e) => setNewBlockedDate(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Reason (e.g., Poya Day, Family Event)"
                      value={newBlockedDateReason}
                      onChange={(e) => setNewBlockedDateReason(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-full bg-[#5b3034] py-2 text-xs font-medium text-white"
                    >
                      Block Date
                    </button>
                  </form>

                  <ul className="mt-4 space-y-2 text-xs">
                    {data.blockedDates.map((bd) => (
                      <li
                        key={bd.id}
                        className="flex items-center justify-between rounded-xl bg-[#fbf8f4] px-3 py-2"
                      >
                        <span>
                          <strong>{bd.blocked_date}</strong> — {bd.reason}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeBlockedDate(bd.id)}
                          className="text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Blocked Time Slots */}
                <div className="rounded-2xl border border-[#ead9d6] bg-white p-6 shadow-2xs">
                  <h3 className="font-display text-xl font-semibold text-[#5b3034]">
                    Block Specific Time Periods
                  </h3>
                  <form onSubmit={addBlockedSlot} className="mt-3 space-y-2.5">
                    <input
                      type="date"
                      required
                      value={slotDate}
                      onChange={(e) => setSlotDate(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        required
                        value={slotStart}
                        onChange={(e) => setSlotStart(e.target.value)}
                        className="rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                      />
                      <input
                        type="time"
                        required
                        value={slotEnd}
                        onChange={(e) => setSlotEnd(e.target.value)}
                        className="rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="Reason"
                      value={slotReason}
                      onChange={(e) => setSlotReason(e.target.value)}
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-full bg-[#5b3034] py-2 text-xs font-medium text-white"
                    >
                      Block Time Slot
                    </button>
                  </form>

                  <ul className="mt-4 space-y-2 text-xs">
                    {data.blockedSlots.map((bs) => (
                      <li
                        key={bs.id}
                        className="flex items-center justify-between rounded-xl bg-[#fbf8f4] px-3 py-2"
                      >
                        <span>
                          <strong>{bs.slot_date}</strong>{" "}
                          {formatTime12h(bs.start_time)}–
                          {formatTime12h(bs.end_time)} ({bs.reason})
                        </span>
                        <button
                          type="button"
                          onClick={() => removeBlockedSlot(bs.id)}
                          className="text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* CUSTOMERS MODULE */}
          {activeTab === "customers" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-[#ead9d6] bg-white p-4 shadow-2xs">
                <p className="text-xs text-[#7a6a67]">
                  Total Guests: <strong>{data.customers.length}</strong>
                </p>
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7a6a67]" />
                  <input
                    type="text"
                    placeholder="Search customer..."
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] py-2 pl-9 pr-3 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {filteredCustomers.map((c) => {
                  const expanded = expandedCustomerMobile === c.mobile;
                  const history = data.appointments.filter(
                    (a) => a.customer_mobile === c.mobile
                  );

                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-[#ead9d6] bg-white p-4 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <h3 className="font-semibold text-[#5b3034]">
                            {c.full_name}
                          </h3>
                          <p className="text-xs text-[#7a6a67]">
                            Mobile: {c.mobile} · WhatsApp: {c.whatsapp}
                            {c.email ? ` · ${c.email}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-5 text-xs">
                          <div className="text-right">
                            <p className="font-semibold text-[#5b3034]">
                              {c.appointment_count} Bookings
                            </p>
                            <p className="text-[#7a6a67]">
                              Total: {formatLkr(c.total_spent_lkr)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCustomerMobile(
                                expanded ? null : c.mobile
                              )
                            }
                            className="rounded-full border border-[#ead9d6] px-3.5 py-1.5 font-medium text-[#5b3034] hover:bg-[#f8eceb]"
                          >
                            {expanded ? "Hide History" : "History"}
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="mt-4 space-y-2 border-t border-[#ead9d6] pt-3 text-xs">
                          {history.map((h) => (
                            <div
                              key={h.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fbf8f4] px-3 py-2"
                            >
                              <span>
                                <strong>{h.booking_ref}</strong> ·{" "}
                                {h.appointment_date}{" "}
                                {formatTime12h(h.start_time)} —{" "}
                                {h.services
                                  .map((s) => s.service_name_snapshot)
                                  .join(", ")}
                              </span>
                              <span className="font-medium capitalize">
                                {h.status} · {formatLkr(h.total_estimated_lkr)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* GALLERY MODULE */}
          {activeTab === "gallery" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleAddGallery}
                className="space-y-3.5 rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs lg:col-span-4"
              >
                <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                  Upload Portfolio Photo
                </h2>
                <input
                  type="text"
                  required
                  placeholder="Photo Title *"
                  value={galTitle}
                  onChange={(e) => setGalTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <select
                  value={galCategory}
                  onChange={(e) => setGalCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                >
                  <option value="Bridal">Bridal</option>
                  <option value="Hair">Hair</option>
                  <option value="Makeup & Nails">Makeup &amp; Nails</option>
                  <option value="Beauty">Beauty</option>
                </select>
                <div>
                  <label className="mb-1 block text-xs text-[#7a6a67]">
                    Upload Image File (JPG/PNG/WebP, max 5MB)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setGalFile(e.target.files?.[0] || null)}
                    className="w-full text-xs"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Or paste Image URL (/images/... or https://...)"
                  value={galUrl}
                  onChange={(e) => setGalUrl(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Alt description (for SEO)"
                  value={galAlt}
                  onChange={(e) => setGalAlt(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-full bg-[#c47b7e] py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
                >
                  Add to Portfolio
                </button>
              </form>

              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
                {data.gallery.map((img) => (
                  <div
                    key={img.id}
                    className="overflow-hidden rounded-2xl border border-[#ead9d6] bg-white shadow-2xs"
                  >
                    <img
                      src={img.image_url}
                      alt={img.alt_text}
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <div className="flex items-center justify-between p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#5b3034]">
                          {img.title}
                        </p>
                        <p className="text-[#7a6a67]">{img.category}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteGalleryImage(img.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* REVIEWS MODULE */}
          {activeTab === "reviews" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleAddTestimonial}
                className="space-y-3.5 rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs lg:col-span-4"
              >
                <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                  Add Testimonial
                </h2>
                <input
                  type="text"
                  required
                  placeholder="Customer Name *"
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Service (e.g., Kandyan Bridal)"
                  value={revTag}
                  onChange={(e) => setRevTag(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                >
                  <option value="5">5 Stars</option>
                  <option value="4">4 Stars</option>
                  <option value="3">3 Stars</option>
                </select>
                <textarea
                  rows={3}
                  required
                  placeholder="Customer quote..."
                  value={revQuote}
                  onChange={(e) => setRevQuote(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-full bg-[#c47b7e] py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
                >
                  Publish Review
                </button>
              </form>

              <div className="space-y-3 lg:col-span-8">
                {data.testimonials.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-start justify-between gap-4 rounded-2xl border border-[#ead9d6] bg-white p-4 text-xs shadow-2xs"
                  >
                    <div>
                      <p className="font-semibold text-[#5b3034]">
                        {t.customer_name} ·{" "}
                        <span className="text-[#c47b7e]">{t.service_tag}</span>{" "}
                        ({t.rating}★)
                      </p>
                      <p className="mt-1.5 text-[#4b403e]">{t.quote}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          toggleTestimonialFeatured(t.id, t.is_featured)
                        }
                        className={`rounded-full px-3 py-1 font-medium ${
                          t.is_featured
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {t.is_featured ? "Visible" : "Hidden"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTestimonial(t.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* OFFERS MODULE */}
          {activeTab === "offers" && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleAddOffer}
                className="space-y-3 rounded-2xl border border-[#ead9d6] bg-white p-5 shadow-2xs lg:col-span-4"
              >
                <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                  Create Special Offer
                </h2>
                <input
                  type="text"
                  required
                  placeholder="Offer Title *"
                  value={offTitle}
                  onChange={(e) => setOffTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Subtitle"
                  value={offSubtitle}
                  onChange={(e) => setOffSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Original LKR"
                    value={offOrigPrice}
                    onChange={(e) => setOffOrigPrice(e.target.value)}
                    className="rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Offer LKR"
                    value={offDealPrice}
                    onChange={(e) => setOffDealPrice(e.target.value)}
                    className="rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Badge text"
                  value={offBadge}
                  onChange={(e) => setOffBadge(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Flyer / Image URL"
                  value={offImage}
                  onChange={(e) => setOffImage(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <textarea
                  rows={3}
                  placeholder="Benefits (one per line)"
                  value={offBenefits}
                  onChange={(e) => setOffBenefits(e.target.value)}
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-full bg-[#c47b7e] py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
                >
                  Publish Offer
                </button>
              </form>

              <div className="space-y-3 lg:col-span-8">
                {data.offers.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#ead9d6] bg-white p-4 text-xs shadow-2xs"
                  >
                    <div>
                      <p className="font-semibold text-[#5b3034]">{o.title}</p>
                      <p className="text-[#7a6a67]">{o.subtitle}</p>
                      {o.offer_price_lkr !== null && (
                        <p className="mt-1 font-medium text-[#c47b7e]">
                          {formatLkr(o.offer_price_lkr)}{" "}
                          {o.original_price_lkr !== null && (
                            <span className="text-[#7a6a67] line-through">
                              {formatLkr(o.original_price_lkr)}
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleOfferActive(o.id, o.is_active)}
                        className={`rounded-full px-3 py-1 font-medium ${
                          o.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {o.is_active ? "Active" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteOffer(o.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SETTINGS MODULE */}
          {activeTab === "settings" && (
            <form
              onSubmit={saveSettings}
              className="max-w-3xl space-y-4 rounded-2xl border border-[#ead9d6] bg-white p-6 shadow-2xs"
            >
              <h2 className="font-display text-2xl font-semibold text-[#5b3034]">
                Salon Profile &amp; Booking Policies
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ["salon_name", "Salon Name"],
                  ["owner_name", "Owner Name"],
                  ["tagline", "Tagline"],
                  ["address", "Avissawella Address"],
                  ["whatsapp_number", "WhatsApp Number (9477...)"],
                  ["phone_display", "Display Phone"],
                  ["email", "Salon Email"],
                  ["instagram_url", "Instagram URL"],
                  ["facebook_url", "Facebook URL"],
                  ["google_maps_url", "Google Maps URL"],
                  ["pending_hold_minutes", "Pending Hold Duration (min)"],
                  ["slot_interval_minutes", "Slot Interval (min)"],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                      {label}
                    </label>
                    <input
                      type="text"
                      value={settingsDraft[key] || ""}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          [key]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                    />
                  </div>
                ))}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                  Payment Policy Message
                </label>
                <textarea
                  rows={2}
                  value={settingsDraft.payment_policy || ""}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({
                      ...prev,
                      payment_policy: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-full bg-[#c47b7e] px-6 py-2.5 text-xs font-medium text-white hover:bg-[#5b3034]"
              >
                <CheckCircle2 className="h-4 w-4" />
                Save Salon Settings
              </button>
            </form>
          )}
        </main>
      </div>

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setRescheduleTarget(null)}
        >
          <form
            onSubmit={submitReschedule}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                Reschedule {rescheduleTarget.booking_ref}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#7a6a67]">
              Guest: {rescheduleTarget.customer_name} · Required duration:{" "}
              {formatDuration(rescheduleTarget.total_duration_minutes)}
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                New Date
              </label>
              <input
                type="date"
                min={data.colomboToday}
                value={rescheduleDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setRescheduleDate(nextDate);
                  setRescheduleTime("");
                  loadRescheduleSlots(
                    nextDate,
                    rescheduleTarget.total_duration_minutes,
                    rescheduleTarget.id
                  );
                }}
                className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5b3034]">
                Available Time Slots
              </label>
              {loadingRescheduleSlots ? (
                <p className="text-xs text-[#7a6a67]">Checking slots...</p>
              ) : (
                <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto">
                  {rescheduleSlots
                    .filter((s) => s.available)
                    .map((s) => (
                      <button
                        key={s.start_time}
                        type="button"
                        onClick={() => setRescheduleTime(s.start_time)}
                        className={`rounded-xl border px-2 py-2 text-xs font-medium ${
                          rescheduleTime === s.start_time
                            ? "border-[#5b3034] bg-[#5b3034] text-white"
                            : "border-[#ead9d6] bg-[#fbf8f4] text-[#5b3034]"
                        }`}
                      >
                        {formatTime12h(s.start_time)}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!rescheduleTime}
              className="w-full rounded-full bg-[#c47b7e] py-2.5 text-xs font-medium text-white hover:bg-[#5b3034] disabled:opacity-50"
            >
              Confirm New Time
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
