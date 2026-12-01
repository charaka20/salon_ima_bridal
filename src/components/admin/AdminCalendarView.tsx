"use client";

import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useMemo, useState } from "react";
import { formatLkr, formatTime12h } from "@/lib/timezone";
import type {
  AppointmentRecord,
  BlockedDateRecord,
  BlockedSlotRecord,
} from "@/lib/types";

interface AdminCalendarViewProps {
  appointments: AppointmentRecord[];
  blockedDates: BlockedDateRecord[];
  blockedSlots: BlockedSlotRecord[];
  colomboToday: string;
  onSelectAppointment: (appt: AppointmentRecord) => void;
}

type CalendarMode = "day" | "week" | "month";

const STATUS_STYLE: Record<string, string> = {
  pending: "border-l-amber-500 bg-amber-50 text-amber-900",
  confirmed: "border-l-emerald-500 bg-emerald-50 text-emerald-900",
  completed: "border-l-sky-500 bg-sky-50 text-sky-900",
  declined: "border-l-rose-400 bg-rose-50/60 text-rose-800 opacity-70",
  cancelled: "border-l-stone-400 bg-stone-100 text-stone-600 opacity-70",
  expired: "border-l-orange-400 bg-orange-50/70 text-orange-800 opacity-70",
};

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function getWeekDates(anchorDate: string): string[] {
  const [y, m, d] = anchorDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const sunday = addDays(anchorDate, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
}

export function AdminCalendarView({
  appointments,
  blockedDates,
  blockedSlots,
  colomboToday,
  onSelectAppointment,
}: AdminCalendarViewProps) {
  const [mode, setMode] = useState<CalendarMode>("week");
  const [anchorDate, setAnchorDate] = useState<string>(colomboToday);

  const activeAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => a.status === "pending" || a.status === "confirmed" || a.status === "completed"
      ),
    [appointments]
  );

  const blockedDateSet = useMemo(
    () => new Map(blockedDates.map((b) => [b.blocked_date, b.reason])),
    [blockedDates]
  );

  function stepRange(direction: -1 | 1) {
    if (mode === "day") {
      setAnchorDate((d) => addDays(d, direction));
    } else if (mode === "week") {
      setAnchorDate((d) => addDays(d, direction * 7));
    } else {
      const [y, m] = anchorDate.split("-").map(Number);
      const next = new Date(Date.UTC(y, m - 1 + direction, 1));
      setAnchorDate(next.toISOString().slice(0, 10));
    }
  }

  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);

  const monthGrid = useMemo(() => {
    const [y, m] = anchorDate.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const startWeekday = first.getUTCDay();
    const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let day = 1; day <= totalDays; day++) {
      const mm = String(m).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      cells.push({ dateStr: `${y}-${mm}-${dd}`, dayNum: day });
    }
    return cells;
  }, [anchorDate]);

  const headerTitle = useMemo(() => {
    const [y, m, d] = anchorDate.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (mode === "day") {
      return dt.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
    }
    if (mode === "week") {
      return `Week of ${weekDates[0]} to ${weekDates[6]}`;
    }
    return dt.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }, [anchorDate, mode, weekDates]);

  const dayAppointments = useMemo(
    () => activeAppointments.filter((a) => a.appointment_date === anchorDate),
    [activeAppointments, anchorDate]
  );

  const dayBlockedSlots = useMemo(
    () => blockedSlots.filter((b) => b.slot_date === anchorDate),
    [blockedSlots, anchorDate]
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#ead9d6] bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => stepRange(-1)}
            className="rounded-xl border border-[#ead9d6] p-2 text-[#5b3034] hover:bg-[#f8eceb]"
            aria-label="Previous"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(colomboToday)}
            className="rounded-xl border border-[#ead9d6] px-3 py-1.5 text-xs font-medium text-[#5b3034] hover:bg-[#f8eceb]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => stepRange(1)}
            className="rounded-xl border border-[#ead9d6] p-2 text-[#5b3034] hover:bg-[#f8eceb]"
            aria-label="Next"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <h3 className="font-display ml-2 text-xl font-semibold text-[#5b3034]">
            {headerTitle}
          </h3>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#ead9d6] bg-[#fbf8f4] p-1">
          {(["day", "week", "month"] as CalendarMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition ${
                mode === m
                  ? "bg-[#5b3034] text-white shadow-2xs"
                  : "text-[#7a6a67] hover:text-[#5b3034]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* DAY VIEW */}
      {mode === "day" && (
        <div className="rounded-2xl border border-[#ead9d6] bg-white p-6 shadow-2xs">
          {blockedDateSet.has(anchorDate) && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
              Holiday / Closed Date: {blockedDateSet.get(anchorDate)}
            </div>
          )}

          {dayBlockedSlots.length > 0 && (
            <div className="mb-4 space-y-2">
              {dayBlockedSlots.map((bs) => (
                <div
                  key={bs.id}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-2 text-xs text-stone-700"
                >
                  Blocked Slot: {formatTime12h(bs.start_time)} –{" "}
                  {formatTime12h(bs.end_time)} ({bs.reason})
                </div>
              ))}
            </div>
          )}

          {dayAppointments.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#7a6a67]">
              No active appointments scheduled for {anchorDate}.
            </div>
          ) : (
            <div className="space-y-3">
              {dayAppointments.map((appt) => (
                <button
                  key={appt.id}
                  type="button"
                  onClick={() => onSelectAppointment(appt)}
                  className={`flex w-full flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ead9d6] border-l-4 p-4 text-left transition hover:shadow-sm ${
                    STATUS_STYLE[appt.status] || "bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {formatTime12h(appt.start_time)} –{" "}
                        {formatTime12h(appt.end_time)}
                      </span>
                      <span className="font-mono text-[11px] opacity-75">
                        ({appt.booking_ref})
                      </span>
                    </div>
                    <p className="mt-1 font-medium">{appt.customer_name}</p>
                    <p className="text-xs opacity-80">
                      {appt.services.map((s) => s.service_name_snapshot).join(", ")}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <span className="inline-block rounded-full bg-white/80 px-2.5 py-0.5 font-semibold uppercase">
                      {appt.status}
                    </span>
                    <p className="mt-1 font-semibold">
                      {formatLkr(appt.total_estimated_lkr)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WEEK VIEW */}
      {mode === "week" && (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDates.map((dStr) => {
            const list = activeAppointments.filter(
              (a) => a.appointment_date === dStr
            );
            const [y, m, d] = dStr.split("-").map(Number);
            const dt = new Date(Date.UTC(y, m - 1, d));
            const dayShort = dt.toLocaleDateString("en-US", {
              weekday: "short",
              timeZone: "UTC",
            });
            const isToday = dStr === colomboToday;
            const isBlocked = blockedDateSet.has(dStr);

            return (
              <div
                key={dStr}
                className={`min-h-[240px] rounded-2xl border p-3 ${
                  isToday
                    ? "border-[#c79a4b] bg-[#fdf5f4]"
                    : "border-[#ead9d6] bg-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAnchorDate(dStr);
                    setMode("day");
                  }}
                  className="mb-3 flex w-full items-center justify-between border-b border-[#ead9d6] pb-2 text-left"
                >
                  <span className="text-xs font-medium uppercase text-[#7a6a67]">
                    {dayShort}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      isToday
                        ? "bg-[#5b3034] text-white"
                        : "text-[#5b3034]"
                    }`}
                  >
                    {d}
                  </span>
                </button>

                {isBlocked && (
                  <div className="mb-2 rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-medium text-rose-700">
                    Closed: {blockedDateSet.get(dStr)}
                  </div>
                )}

                <div className="space-y-2">
                  {list.length === 0 ? (
                    <p className="text-[11px] text-[#7a6a67]/70">No bookings</p>
                  ) : (
                    list.map((appt) => (
                      <button
                        key={appt.id}
                        type="button"
                        onClick={() => onSelectAppointment(appt)}
                        className={`w-full rounded-lg border border-[#ead9d6] border-l-4 p-2 text-left text-[11px] transition hover:shadow-xs ${
                          STATUS_STYLE[appt.status] || "bg-white"
                        }`}
                      >
                        <p className="font-semibold">
                          {formatTime12h(appt.start_time)}
                        </p>
                        <p className="truncate font-medium">
                          {appt.customer_name}
                        </p>
                        <p className="truncate opacity-75">
                          {appt.services[0]?.service_name_snapshot}
                          {appt.services.length > 1
                            ? ` +${appt.services.length - 1}`
                            : ""}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTH VIEW */}
      {mode === "month" && (
        <div className="rounded-2xl border border-[#ead9d6] bg-white p-4 shadow-2xs">
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium uppercase text-[#7a6a67]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1.5">
                {d}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-2">
            {monthGrid.map((cell, i) => {
              if (!cell.dateStr || !cell.dayNum) {
                return <div key={`m-empty-${i}`} className="h-24 rounded-xl bg-stone-50/40" />;
              }
              const list = activeAppointments.filter(
                (a) => a.appointment_date === cell.dateStr
              );
              const isToday = cell.dateStr === colomboToday;
              const isBlocked = blockedDateSet.has(cell.dateStr);

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    setAnchorDate(cell.dateStr!);
                    setMode("day");
                  }}
                  className={`flex h-24 flex-col items-start justify-between rounded-xl border p-2 text-left transition hover:border-[#c47b7e] ${
                    isToday
                      ? "border-[#c79a4b] bg-[#fdf5f4]"
                      : isBlocked
                        ? "border-rose-200 bg-rose-50/40"
                        : "border-[#ead9d6] bg-white"
                  }`}
                >
                  <span
                    className={`text-xs font-semibold ${
                      isToday ? "text-[#c47b7e]" : "text-[#5b3034]"
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  <div className="w-full space-y-1 overflow-hidden">
                    {isBlocked && (
                      <div className="truncate rounded bg-rose-100 px-1.5 py-0.5 text-[10px] text-rose-700">
                        Holiday
                      </div>
                    )}
                    {list.slice(0, 2).map((a) => (
                      <div
                        key={a.id}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          a.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {formatTime12h(a.start_time)} {a.customer_name}
                      </div>
                    ))}
                    {list.length > 2 && (
                      <div className="text-[10px] font-medium text-[#7a6a67]">
                        +{list.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
