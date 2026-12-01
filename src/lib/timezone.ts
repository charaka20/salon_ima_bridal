export const SALON_TIMEZONE = "Asia/Colombo";

export interface ColomboNow {
  dateStr: string;
  timeStr: string;
  minutes: number;
  isoTimestamp: string;
}

/**
 * Returns the current wall-clock date, time, and minutes-since-midnight in Asia/Colombo (UTC+05:30).
 */
export function getColomboNow(referenceDate: Date = new Date()): ColomboNow {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: SALON_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(referenceDate);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  const hour = map.hour === "24" ? "00" : map.hour;
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const timeStr = `${hour}:${map.minute}`;
  const minutes = Number(hour) * 60 + Number(map.minute);

  return {
    dateStr,
    timeStr,
    minutes,
    isoTimestamp: referenceDate.toISOString(),
  };
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns 0 (Sunday) .. 6 (Saturday) for a YYYY-MM-DD date string.
 */
export function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function timeToMinutes(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) throw new Error(`Invalid time format: ${hhmm}`);
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) {
    throw new Error(`Time out of range: ${hhmm}`);
  }
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  let h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${mStr} ${suffix}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  const hrLabel = hrs === 1 ? "1 hr" : `${hrs} hrs`;
  return rem === 0 ? hrLabel : `${hrLabel} ${rem} min`;
}

export function formatLkr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "Consultation";
  return `LKR ${amount.toLocaleString("en-LK")}`;
}

export function addMinutesIso(minutesFromNow: number, from: Date = new Date()): string {
  return new Date(from.getTime() + minutesFromNow * 60_000).toISOString();
}
