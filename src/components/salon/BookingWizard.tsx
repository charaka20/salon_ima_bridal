"use client";

import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatDuration, formatLkr, formatTime12h } from "@/lib/timezone";
import type {
  AppointmentRecord,
  BlockedDateRecord,
  BusinessHourRecord,
  SalonSettingsMap,
  ServiceCategory,
  ServiceItem,
} from "@/lib/types";

interface AvailabilitySlot {
  start_time: string;
  end_time: string;
  available: boolean;
  reason?: string;
}

interface AvailabilityResponse {
  date: string;
  is_open: boolean;
  closed_reason?: string;
  open_time?: string;
  close_time?: string;
  total_duration_minutes: number;
  slots: AvailabilitySlot[];
}

interface BookingWizardProps {
  categories: ServiceCategory[];
  services: ServiceItem[];
  businessHours: BusinessHourRecord[];
  blockedDates: BlockedDateRecord[];
  settings: SalonSettingsMap;
  colomboToday: string;
  selectedServiceIds: number[];
  onToggleServiceId: (serviceId: number) => void;
  onClearServices: () => void;
}

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_BADGE_MAP: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  confirmed: "bg-emerald-100 text-emerald-800 border-emerald-200",
  declined: "bg-rose-100 text-rose-800 border-rose-200",
  cancelled: "bg-stone-100 text-stone-700 border-stone-200",
  completed: "bg-sky-100 text-sky-800 border-sky-200",
  expired: "bg-orange-100 text-orange-800 border-orange-200",
};

function formatDateHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function BookingWizard({
  categories,
  services,
  businessHours,
  blockedDates,
  settings,
  colomboToday,
  selectedServiceIds,
  onToggleServiceId,
  onClearServices,
}: BookingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [activeCategorySlug, setActiveCategorySlug] = useState<string>("all");

  // Calendar state
  const [todayYear, todayMonth] = colomboToday.split("-").map(Number);
  const [calYear, setCalYear] = useState<number>(todayYear);
  const [calMonth, setCalMonth] = useState<number>(todayMonth - 1); // 0-based
  const [selectedDate, setSelectedDate] = useState<string>("");

  // Time slots state
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedStartTime, setSelectedStartTime] = useState<string>("");

  // Customer info state
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [customerWhatsapp, setCustomerWhatsapp] = useState("");
  const [sameAsMobile, setSameAsMobile] = useState(true);
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<{
    appointment: Omit<AppointmentRecord, "internal_note">;
    ownerWhatsappUrl: string;
  } | null>(null);

  // Lookup state
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupRef, setLookupRef] = useState("");
  const [lookupMobile, setLookupMobile] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<Omit<
    AppointmentRecord,
    "internal_note"
  > | null>(null);

  const bookableCategories = useMemo(
    () => categories.filter((c) => !c.is_bridal),
    [categories]
  );

  const bookableServices = useMemo(
    () => services.filter((s) => !s.is_consultation),
    [services]
  );

  const filteredServices = useMemo(() => {
    if (activeCategorySlug === "all") return bookableServices;
    return bookableServices.filter((s) => s.category_slug === activeCategorySlug);
  }, [bookableServices, activeCategorySlug]);

  const selectedServices = useMemo(
    () => bookableServices.filter((s) => selectedServiceIds.includes(s.id)),
    [bookableServices, selectedServiceIds]
  );

  const totalDuration = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.duration_minutes, 0),
    [selectedServices]
  );

  const totalPrice = useMemo(
    () => selectedServices.reduce((sum, s) => sum + (s.price_lkr ?? 0), 0),
    [selectedServices]
  );

  const blockedDateMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const bd of blockedDates) {
      map.set(bd.blocked_date, bd.reason);
    }
    return map;
  }, [blockedDates]);

  const hoursMap = useMemo(() => {
    const map = new Map<number, BusinessHourRecord>();
    for (const bh of businessHours) {
      map.set(bh.day_of_week, bh);
    }
    return map;
  }, [businessHours]);

  // Fetch availability whenever date or totalDuration changes
  useEffect(() => {
    if (!selectedDate || totalDuration <= 0) {
      setAvailability(null);
      return;
    }

    let cancelled = false;
    async function loadSlots() {
      setLoadingSlots(true);
      setSlotsError(null);
      try {
        const res = await fetch(
          `/api/availability?date=${encodeURIComponent(selectedDate)}&duration=${totalDuration}`
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setSlotsError(data.error || "Unable to fetch time slots.");
          setAvailability(null);
        } else {
          setAvailability(data);
          // Clear selected start time if it's no longer available
          if (selectedStartTime) {
            const match = (data as AvailabilityResponse).slots.find(
              (s) => s.start_time === selectedStartTime && s.available
            );
            if (!match) setSelectedStartTime("");
          }
        }
      } catch {
        if (!cancelled) setSlotsError("Could not check availability. Please try again.");
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    }

    loadSlots();
    return () => {
      cancelled = true;
    };
  }, [selectedDate, totalDuration]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(Date.UTC(calYear, calMonth, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();

    const cells: Array<{
      dateStr: string | null;
      dayNum: number | null;
      disabled: boolean;
      reason?: string;
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null, disabled: true });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(calMonth + 1).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      const dateStr = `${calYear}-${mm}-${dd}`;
      const dow = new Date(Date.UTC(calYear, calMonth, day)).getUTCDay();
      const bh = hoursMap.get(dow);
      const blockedReason = blockedDateMap.get(dateStr);

      let disabled = false;
      let reason: string | undefined;

      if (dateStr < colomboToday) {
        disabled = true;
        reason = "Past date";
      } else if (blockedReason) {
        disabled = true;
        reason = blockedReason;
      } else if (!bh || !bh.is_open) {
        disabled = true;
        reason = "Salon Closed";
      }

      cells.push({ dateStr, dayNum: day, disabled, reason });
    }

    return cells;
  }, [calYear, calMonth, colomboToday, blockedDateMap, hoursMap]);

  const monthLabel = useMemo(() => {
    return new Date(Date.UTC(calYear, calMonth, 1)).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }, [calYear, calMonth]);

  const canGoPrevMonth =
    calYear > todayYear || (calYear === todayYear && calMonth > todayMonth - 1);

  function goPrevMonth() {
    if (!canGoPrevMonth) return;
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  }

  async function handleSubmitBooking(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_ids: selectedServiceIds,
          appointment_date: selectedDate,
          start_time: selectedStartTime,
          customer_name: customerName,
          customer_mobile: customerMobile,
          customer_whatsapp: sameAsMobile ? customerMobile : customerWhatsapp,
          customer_email: customerEmail,
          customer_notes: customerNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Unable to submit appointment request.");
        // If conflict, return user to time slot step and refresh slots
        if (res.status === 409) {
          setStep(3);
          setSelectedStartTime("");
        }
        return;
      }

      setConfirmedBooking(data);
      setStep(5);
    } catch {
      setSubmitError("Network error while submitting your booking. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetBooking() {
    onClearServices();
    setSelectedDate("");
    setSelectedStartTime("");
    setConfirmedBooking(null);
    setSubmitError(null);
    setStep(1);
  }

  async function handleLookupBooking(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/bookings?ref=${encodeURIComponent(lookupRef.trim())}&mobile=${encodeURIComponent(lookupMobile.trim())}`
      );
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || "Booking not found.");
      } else {
        setLookupResult(data.appointment);
      }
    } catch {
      setLookupError("Unable to check booking status right now.");
    } finally {
      setLookupLoading(false);
    }
  }

  const chosenSlot = availability?.slots.find(
    (s) => s.start_time === selectedStartTime
  );

  return (
    <section id="booking" className="bg-[#fbf8f4] py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#c79a4b]/40 bg-white px-4 py-1.5 text-xs font-medium uppercase tracking-[0.2em] text-[#5b3034]">
            <CalendarDays className="h-3.5 w-3.5 text-[#c79a4b]" />
            Real-Time Sri Lanka Time (Asia/Colombo)
          </div>
          <h2 className="font-display text-4xl font-semibold text-[#5b3034] sm:text-5xl">
            Book Your Salon Appointment
          </h2>
          <p className="mt-4 text-base text-[#4b403e]">
            Select one or multiple beauty, hair, or makeup treatments. Estimated
            duration &amp; LKR total update automatically, and only conflict-free
            time slots are shown.
          </p>
        </div>

        {/* Stepper Indicator */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2 sm:gap-4">
          {[
            { num: 1, label: "Services" },
            { num: 2, label: "Date" },
            { num: 3, label: "Time" },
            { num: 4, label: "Your Details" },
            { num: 5, label: "Confirmation" },
          ].map((item) => {
            const active = step === item.num;
            const done = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                disabled={item.num > step && !(item.num === 2 && selectedServices.length > 0)}
                onClick={() => {
                  if (step === 5 && item.num < 5) return;
                  if (item.num <= step) setStep(item.num as 1 | 2 | 3 | 4 | 5);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-all ${
                  active
                    ? "border-[#5b3034] bg-[#5b3034] text-white shadow-sm"
                    : done
                      ? "border-[#c47b7e]/50 bg-[#f8eceb] text-[#5b3034]"
                      : "border-[#ead9d6] bg-white text-[#7a6a67]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                    active
                      ? "bg-white text-[#5b3034]"
                      : done
                        ? "bg-[#c47b7e] text-white"
                        : "bg-[#f8eceb] text-[#5b3034]"
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : item.num}
                </span>
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Main Booking Card */}
        <div className="mt-8 overflow-hidden rounded-3xl border border-[#ead9d6] bg-white shadow-lg">
          <div className="grid lg:grid-cols-12">
            {/* Left Main Flow */}
            <div className="p-6 sm:p-8 lg:col-span-8">
              {/* STEP 1: SERVICE SELECTION */}
              {step === 1 && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                        Step 1 — Select Your Services
                      </h3>
                      <p className="text-xs text-[#7a6a67]">
                        Combine multiple treatments in a single visit. Looking for
                        bridal dressing?{" "}
                        <a
                          href="#bridal"
                          className="font-medium text-[#c47b7e] underline underline-offset-2"
                        >
                          Request a Bridal Consultation
                        </a>
                        .
                      </p>
                    </div>
                  </div>

                  {/* Category filter pills */}
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveCategorySlug("all")}
                      className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                        activeCategorySlug === "all"
                          ? "bg-[#5b3034] text-white"
                          : "border border-[#ead9d6] bg-[#fbf8f4] text-[#4b403e] hover:border-[#c47b7e]"
                      }`}
                    >
                      All Services
                    </button>
                    {bookableCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveCategorySlug(cat.slug)}
                        className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                          activeCategorySlug === cat.slug
                            ? "bg-[#5b3034] text-white"
                            : "border border-[#ead9d6] bg-[#fbf8f4] text-[#4b403e] hover:border-[#c47b7e]"
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>

                  {/* Services Checklist */}
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {filteredServices.map((svc) => {
                      const selected = selectedServiceIds.includes(svc.id);
                      const available = Boolean(svc.is_available);

                      return (
                        <button
                          key={svc.id}
                          type="button"
                          disabled={!available}
                          onClick={() => onToggleServiceId(svc.id)}
                          className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                            !available
                              ? "cursor-not-allowed border-[#ead9d6] bg-stone-50 opacity-60"
                              : selected
                                ? "border-[#c47b7e] bg-[#fdf5f4] shadow-sm ring-1 ring-[#c47b7e]/40"
                                : "border-[#ead9d6] bg-white hover:border-[#c47b7e]"
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-medium text-[#5b3034]">
                                {svc.name}
                              </span>
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs transition ${
                                  selected
                                    ? "border-[#c47b7e] bg-[#c47b7e] text-white"
                                    : "border-[#ead9d6] bg-[#fbf8f4]"
                                }`}
                              >
                                {selected && <Check className="h-3 w-3" />}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-[#7a6a67]">
                              {svc.description}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-[#ead9d6]/70 pt-2.5 text-xs">
                            <span className="inline-flex items-center gap-1 text-[#7a6a67]">
                              <Clock className="h-3.5 w-3.5 text-[#c79a4b]" />
                              {svc.duration_minutes} min
                            </span>
                            {available ? (
                              <span className="font-semibold text-[#5b3034]">
                                {formatLkr(svc.price_lkr)}
                              </span>
                            ) : (
                              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                                Temporarily Unavailable
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      disabled={selectedServices.length === 0}
                      onClick={() => setStep(2)}
                      className="rounded-full bg-[#c47b7e] px-7 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#5b3034] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Continue to Date Selection →
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: DATE SELECTION */}
              {step === 2 && (
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                        Step 2 — Choose Your Date
                      </h3>
                      <p className="text-xs text-[#7a6a67]">
                        Past dates, weekly closed days, and salon holidays are
                        automatically disabled.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs font-medium text-[#c47b7e] hover:text-[#5b3034]"
                    >
                      ← Edit Services
                    </button>
                  </div>

                  <div className="mt-6 rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-4 sm:p-6">
                    <div className="mb-4 flex items-center justify-between">
                      <button
                        type="button"
                        disabled={!canGoPrevMonth}
                        onClick={goPrevMonth}
                        className="rounded-full border border-[#ead9d6] bg-white p-2 text-[#5b3034] transition hover:bg-[#f8eceb] disabled:opacity-40"
                        aria-label="Previous month"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <h4 className="font-display text-xl font-semibold text-[#5b3034]">
                        {monthLabel}
                      </h4>
                      <button
                        type="button"
                        onClick={goNextMonth}
                        className="rounded-full border border-[#ead9d6] bg-white p-2 text-[#5b3034] transition hover:bg-[#f8eceb]"
                        aria-label="Next month"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-[#7a6a67]">
                      {WEEKDAY_HEADERS.map((d) => (
                        <div key={d} className="py-1.5">
                          {d}
                        </div>
                      ))}
                    </div>

                    <div className="mt-1 grid grid-cols-7 gap-1.5">
                      {calendarDays.map((cell, idx) => {
                        if (!cell.dateStr || !cell.dayNum) {
                          return <div key={`empty-${idx}`} className="h-11" />;
                        }
                        const isSelected = selectedDate === cell.dateStr;
                        const isToday = cell.dateStr === colomboToday;

                        return (
                          <button
                            key={cell.dateStr}
                            type="button"
                            disabled={cell.disabled}
                            title={cell.reason || cell.dateStr}
                            onClick={() => {
                              setSelectedDate(cell.dateStr!);
                              setSelectedStartTime("");
                            }}
                            className={`relative flex h-11 flex-col items-center justify-center rounded-xl text-sm font-medium transition ${
                              cell.disabled
                                ? "cursor-not-allowed bg-stone-100/70 text-stone-300 line-through"
                                : isSelected
                                  ? "bg-[#5b3034] text-white shadow-sm"
                                  : isToday
                                    ? "border border-[#c79a4b] bg-white text-[#5b3034] hover:bg-[#f8eceb]"
                                    : "border border-[#ead9d6]/70 bg-white text-[#4b403e] hover:border-[#c47b7e] hover:bg-[#fdf5f4]"
                            }`}
                          >
                            <span>{cell.dayNum}</span>
                            {isToday && !isSelected && (
                              <span className="h-1 w-1 rounded-full bg-[#c79a4b]" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-[#7a6a67]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded border border-[#c79a4b] bg-white" />
                        Today (Colombo)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded bg-[#5b3034]" />
                        Selected
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded bg-stone-200" />
                        Closed / Unavailable
                      </span>
                    </div>
                  </div>

                  <div className="mt-6 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="rounded-full border border-[#ead9d6] px-6 py-2.5 text-sm font-medium text-[#5b3034] hover:bg-[#f8eceb]"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      disabled={!selectedDate}
                      onClick={() => setStep(3)}
                      className="rounded-full bg-[#c47b7e] px-7 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#5b3034] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Check Available Times →
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: TIME SLOT SELECTION */}
              {step === 3 && (
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                        Step 3 — Select an Available Time
                      </h3>
                      <p className="text-xs text-[#7a6a67]">
                        {formatDateHeading(selectedDate)} · Total treatment time:{" "}
                        <strong className="text-[#5b3034]">
                          {formatDuration(totalDuration)}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="text-xs font-medium text-[#c47b7e] hover:text-[#5b3034]"
                    >
                      ← Change Date
                    </button>
                  </div>

                  <div className="mt-6">
                    {loadingSlots ? (
                      <div className="rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-10 text-center text-sm text-[#7a6a67]">
                        Checking live salon availability in Asia/Colombo time...
                      </div>
                    ) : slotsError ? (
                      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
                        {slotsError}
                      </div>
                    ) : availability && !availability.is_open ? (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
                        {availability.closed_reason || "Salon is closed on this date."}
                      </div>
                    ) : availability ? (
                      <>
                        {availability.open_time && availability.close_time && (
                          <div className="mb-4 flex items-center justify-between rounded-xl bg-[#f8eceb] px-4 py-2.5 text-xs text-[#5b3034]">
                            <span>
                              Salon Hours:{" "}
                              <strong>
                                {formatTime12h(availability.open_time)} –{" "}
                                {formatTime12h(availability.close_time)}
                              </strong>
                            </span>
                            <span>
                              {
                                availability.slots.filter((s) => s.available)
                                  .length
                              }{" "}
                              slots open
                            </span>
                          </div>
                        )}

                        {availability.slots.filter((s) => s.available).length ===
                        0 ? (
                          <div className="rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-8 text-center">
                            <AlertCircle className="mx-auto h-8 w-8 text-[#c47b7e]" />
                            <p className="mt-2 font-medium text-[#5b3034]">
                              No uninterrupted slots left on this date for{" "}
                              {formatDuration(totalDuration)}.
                            </p>
                            <p className="mt-1 text-xs text-[#7a6a67]">
                              Please choose another date or split services across
                              visits.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                            {availability.slots.map((slot) => {
                              const isPicked = selectedStartTime === slot.start_time;
                              return (
                                <button
                                  key={slot.start_time}
                                  type="button"
                                  disabled={!slot.available}
                                  title={
                                    slot.available
                                      ? `${formatTime12h(slot.start_time)} – ${formatTime12h(slot.end_time)}`
                                      : slot.reason
                                  }
                                  onClick={() => setSelectedStartTime(slot.start_time)}
                                  className={`rounded-xl border px-3 py-3 text-left transition ${
                                    !slot.available
                                      ? "cursor-not-allowed border-stone-200 bg-stone-50 text-stone-400"
                                      : isPicked
                                        ? "border-[#5b3034] bg-[#5b3034] text-white shadow-sm"
                                        : "border-[#ead9d6] bg-white text-[#5b3034] hover:border-[#c47b7e] hover:bg-[#fdf5f4]"
                                  }`}
                                >
                                  <div className="text-sm font-semibold">
                                    {formatTime12h(slot.start_time)}
                                  </div>
                                  <div
                                    className={`mt-0.5 text-[11px] ${
                                      !slot.available
                                        ? "text-stone-400"
                                        : isPicked
                                          ? "text-white/80"
                                          : "text-[#7a6a67]"
                                    }`}
                                  >
                                    {slot.available
                                      ? `Ends ${formatTime12h(slot.end_time)}`
                                      : slot.reason || "Unavailable"}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>

                  <div className="mt-6 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="rounded-full border border-[#ead9d6] px-6 py-2.5 text-sm font-medium text-[#5b3034] hover:bg-[#f8eceb]"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      disabled={!selectedStartTime}
                      onClick={() => setStep(4)}
                      className="rounded-full bg-[#c47b7e] px-7 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#5b3034] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Continue to Your Details →
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: CUSTOMER DETAILS */}
              {step === 4 && (
                <form onSubmit={handleSubmitBooking}>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#5b3034]">
                        Step 4 — Your Contact Details
                      </h3>
                      <p className="text-xs text-[#7a6a67]">
                        No advance payment required — pay directly at the salon.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-xs font-medium text-[#c47b7e] hover:text-[#5b3034]"
                    >
                      ← Change Time
                    </button>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Kavindi Jayasinghe"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Mobile Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="077 123 4567"
                        value={customerMobile}
                        onChange={(e) => setCustomerMobile(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                          WhatsApp Number *
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#7a6a67]">
                          <input
                            type="checkbox"
                            checked={sameAsMobile}
                            onChange={(e) => setSameAsMobile(e.target.checked)}
                            className="accent-[#c47b7e]"
                          />
                          Same as mobile
                        </label>
                      </div>
                      <input
                        type="tel"
                        required
                        disabled={sameAsMobile}
                        placeholder="077 123 4567"
                        value={sameAsMobile ? customerMobile : customerWhatsapp}
                        onChange={(e) => setCustomerWhatsapp(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none disabled:opacity-65"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Email Address (Optional)
                      </label>
                      <input
                        type="email"
                        placeholder="you@example.com"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#5b3034]">
                        Special Requests (Optional)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Any hair sensitivity, skin allergies, or styling preferences..."
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-4 py-2.5 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                      />
                    </div>
                  </div>

                  {submitError && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                      {submitError}
                    </div>
                  )}

                  <div className="mt-5 rounded-xl border border-[#c79a4b]/30 bg-[#fbf8f4] px-4 py-3 text-xs text-[#7a6a67]">
                    <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-[#c79a4b]" />
                    {settings.payment_policy} Submitting holds your slot for{" "}
                    {settings.pending_hold_minutes || "30"} minutes while Imalka
                    reviews &amp; confirms your booking.
                  </div>

                  <div className="mt-6 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="rounded-full border border-[#ead9d6] px-6 py-2.5 text-sm font-medium text-[#5b3034] hover:bg-[#f8eceb]"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-full bg-[#c47b7e] px-8 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#5b3034] disabled:opacity-60"
                    >
                      {submitting
                        ? "Confirming Slot Availability..."
                        : "Submit Appointment Request"}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 5: CONFIRMATION */}
              {step === 5 && confirmedBooking && (
                <div className="py-4 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-[#c79a4b]">
                    <CheckCircle2 className="h-9 w-9" />
                  </div>
                  <div className="mt-4 flex items-center justify-center gap-2">
                    <span className="text-xs font-medium uppercase tracking-widest text-[#7a6a67]">
                      Appointment request
                    </span>
                    <span className="rounded-full border border-amber-200 bg-amber-100 px-3 py-0.5 text-xs font-semibold text-amber-800">
                      Pending
                    </span>
                  </div>

                  <h3 className="font-display mt-3 text-3xl font-semibold text-[#5b3034]">
                    Request received!
                  </h3>
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#4b403e]">
                    Thank you for choosing{" "}
                    <strong>{settings.salon_name}</strong>. Your appointment
                    request has been submitted successfully. Imalka will review
                    your request and contact you to confirm your appointment.
                  </p>
                  <p className="mt-2 text-xs font-medium text-[#c47b7e]">
                    Your appointment is not confirmed until the salon approves it.
                    Your slot is temporarily reserved for{" "}
                    {settings.pending_hold_minutes || "30"} minutes.
                  </p>

                  <div className="mx-auto mt-6 max-w-md rounded-2xl border border-[#ead9d6] bg-[#fbf8f4] p-5 text-left text-sm">
                    <div className="flex items-center justify-between border-b border-[#ead9d6] pb-3">
                      <span className="text-xs text-[#7a6a67]">
                        Booking Reference
                      </span>
                      <span className="font-mono text-sm font-bold text-[#5b3034]">
                        {confirmedBooking.appointment.booking_ref}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#7a6a67]">Date</span>
                        <span className="font-medium text-[#5b3034]">
                          {confirmedBooking.appointment.appointment_date}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#7a6a67]">Time</span>
                        <span className="font-medium text-[#5b3034]">
                          {formatTime12h(confirmedBooking.appointment.start_time)}{" "}
                          – {formatTime12h(confirmedBooking.appointment.end_time)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#7a6a67]">Duration</span>
                        <span className="font-medium text-[#5b3034]">
                          {formatDuration(
                            confirmedBooking.appointment.total_duration_minutes
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#7a6a67]">Estimated Total</span>
                        <span className="font-semibold text-[#5b3034]">
                          {formatLkr(
                            confirmedBooking.appointment.total_estimated_lkr
                          )}{" "}
                          (Pay at salon)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                    <a
                      href={confirmedBooking.ownerWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#1fb857]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Send Summary on WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={handleResetBooking}
                      className="rounded-full border border-[#ead9d6] px-6 py-3 text-sm font-medium text-[#5b3034] hover:bg-[#f8eceb]"
                    >
                      Book Another Appointment
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right Live Booking Summary Sidebar */}
            <aside className="border-t border-[#ead9d6] bg-[#fdf5f4] p-6 sm:p-8 lg:col-span-4 lg:border-l lg:border-t-0">
              <div className="flex items-center justify-between border-b border-[#ead9d6] pb-4">
                <h4 className="font-display text-xl font-semibold text-[#5b3034]">
                  Your Appointment Summary
                </h4>
                {selectedServices.length > 0 && step < 5 && (
                  <button
                    type="button"
                    onClick={onClearServices}
                    className="text-xs text-[#c47b7e] hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              {selectedServices.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#7a6a67]">
                  Select one or more treatments on the left to calculate your
                  combined duration and estimated LKR total.
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <ul className="space-y-2.5">
                    {selectedServices.map((svc) => (
                      <li
                        key={svc.id}
                        className="flex items-start justify-between gap-2 rounded-xl bg-white p-3 text-xs shadow-2xs"
                      >
                        <div>
                          <p className="font-medium text-[#5b3034]">{svc.name}</p>
                          <p className="text-[#7a6a67]">
                            {svc.duration_minutes} minutes
                          </p>
                        </div>
                        <span className="font-semibold text-[#5b3034]">
                          {formatLkr(svc.price_lkr)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {selectedDate && (
                    <div className="rounded-xl bg-white p-3 text-xs shadow-2xs">
                      <span className="text-[#7a6a67]">Selected Date &amp; Time</span>
                      <p className="mt-0.5 font-medium text-[#5b3034]">
                        {formatDateHeading(selectedDate)}
                      </p>
                      {selectedStartTime && (
                        <p className="mt-0.5 font-semibold text-[#c47b7e]">
                          {formatTime12h(selectedStartTime)}
                          {chosenSlot
                            ? ` – ${formatTime12h(chosenSlot.end_time)}`
                            : ""}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="space-y-2 border-t border-[#ead9d6] pt-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[#7a6a67]">Total duration</span>
                      <span className="font-semibold text-[#5b3034]">
                        {formatDuration(totalDuration)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#7a6a67]">Estimated price</span>
                      <span className="font-display text-2xl font-semibold text-[#5b3034]">
                        {formatLkr(totalPrice)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7a6a67]">
                      Payment: <strong>Pay at salon</strong> · Prices are locked
                      upon submission.
                    </p>
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>

        {/* Customer Booking Status Lookup */}
        <div className="mt-6 rounded-2xl border border-[#ead9d6] bg-white px-6 py-4 shadow-2xs">
          <button
            type="button"
            onClick={() => setLookupOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left text-sm font-medium text-[#5b3034]"
          >
            <span className="inline-flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#c79a4b]" />
              Already requested an appointment? Check your booking status
            </span>
            <span className="text-xs text-[#c47b7e]">
              {lookupOpen ? "Hide" : "Check Status →"}
            </span>
          </button>

          {lookupOpen && (
            <div className="mt-4 border-t border-[#ead9d6] pt-4">
              <form
                onSubmit={handleLookupBooking}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <label className="mb-1 block text-xs text-[#7a6a67]">
                    Booking Reference
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., IMA-20261205-A1B2"
                    value={lookupRef}
                    onChange={(e) => setLookupRef(e.target.value)}
                    className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3.5 py-2 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                  />
                </div>
                <div className="flex-1">
                  <label className="mb-1 block text-xs text-[#7a6a67]">
                    Mobile Number Used
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="077 123 4567"
                    value={lookupMobile}
                    onChange={(e) => setLookupMobile(e.target.value)}
                    className="w-full rounded-xl border border-[#ead9d6] bg-[#fbf8f4] px-3.5 py-2 text-sm text-[#4b403e] focus:border-[#c47b7e] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5b3034] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#432125] disabled:opacity-60"
                >
                  <Search className="h-4 w-4" />
                  {lookupLoading ? "Checking..." : "Lookup"}
                </button>
              </form>

              {lookupError && (
                <p className="mt-3 text-xs text-rose-700">{lookupError}</p>
              )}

              {lookupResult && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ead9d6] bg-[#fbf8f4] p-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#5b3034]">
                        {lookupResult.booking_ref}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                          STATUS_BADGE_MAP[lookupResult.status] || "bg-stone-100"
                        }`}
                      >
                        {lookupResult.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[#4b403e]">
                      {lookupResult.appointment_date} ·{" "}
                      {formatTime12h(lookupResult.start_time)} –{" "}
                      {formatTime12h(lookupResult.end_time)} ·{" "}
                      {lookupResult.services
                        .map((s) => s.service_name_snapshot)
                        .join(", ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[#7a6a67]">Estimated Total</span>
                    <p className="text-sm font-semibold text-[#5b3034]">
                      {formatLkr(lookupResult.total_estimated_lkr)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
