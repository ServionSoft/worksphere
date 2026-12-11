export type GanttZoom = "day" | "week" | "month";

export const PX_PER_DAY: Record<GanttZoom, number> = {
  day: 32,
  week: 14,
  /** Wide enough that Sep 2026 … Nov 2026 labels stay readable. */
  month: 8,
};

/** Parse YYYY-MM-DD as local midnight. */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toIsoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseDay(iso);
  d.setDate(d.getDate() + days);
  return toIsoDay(d);
}

/** Whole calendar days from a → b (can be negative). */
export function diffDays(a: string, b: string): number {
  const ms = parseDay(b).getTime() - parseDay(a).getTime();
  return Math.round(ms / 86400000);
}

/** Normalize any date-ish string to YYYY-MM-DD for range math. */
export function dayKey(value: string | null | undefined): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  // Leading ISO calendar date (API / <input type="date">) — no TZ shift.
  const leading = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (leading) return leading[1];
  // Embedded ISO (e.g. full locale Date string with a YYYY-MM-DD inside).
  const embedded = s.match(/\d{4}-\d{2}-\d{2}/);
  if (embedded) return embedded[0];
  // Locale strings MUST include a 4-digit year. Bare "Sep 15" parses as 2001
  // in Chromium — never accept that.
  if (!/\b\d{4}\b/.test(s)) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  const key = toIsoDay(d);
  const y = Number(key.slice(0, 4));
  if (y < 2000 || y > 2100) return null;
  return key;
}

export function minIso(dates: string[]): string | null {
  const valid = dates
    .map((d) => dayKey(d))
    .filter((d): d is string => Boolean(d));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => (a < b ? a : b));
}

export function maxIso(dates: string[]): string | null {
  const valid = dates
    .map((d) => dayKey(d))
    .filter((d): d is string => Boolean(d));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => (a > b ? a : b));
}

export function computeRange(
  dates: string[],
  paddingDays: number
): { start: string; end: string } {
  const today = toIsoDay(new Date());
  const start = minIso(dates) ?? today;
  const end = maxIso(dates) ?? addDays(today, 30);
  // Same-day (or inverted) pools still need a visible 1-day window.
  const ordered = end < start ? { start: end, end: start } : { start, end };
  return {
    start: addDays(ordered.start, -paddingDays),
    end: addDays(ordered.end, paddingDays),
  };
}

/** Expand a range to full calendar months (for Month zoom axis). */
export function snapRangeToMonths(
  start: string,
  end: string
): { start: string; end: string } {
  const s = parseDay(dayKey(start) || start);
  const e = parseDay(dayKey(end) || end);
  const monthStart = new Date(s.getFullYear(), s.getMonth(), 1);
  const monthEnd = new Date(e.getFullYear(), e.getMonth() + 1, 0);
  return { start: toIsoDay(monthStart), end: toIsoDay(monthEnd) };
}

export function dateToX(
  date: string,
  rangeStart: string,
  pxPerDay: number
): number {
  return diffDays(rangeStart, date) * pxPerDay;
}

/**
 * Bar position clamped into the visible chart so schedules that start
 * before rangeStart (or end after rangeEnd) still paint instead of
 * being fully clipped by overflow:hidden ancestors.
 */
export function visibleBarGeometry(
  startDate: string,
  dueDate: string,
  rangeStart: string,
  rangeEnd: string,
  pxPerDay: number,
  chartWidth: number
): { left: number; width: number } | null {
  const start = dayKey(startDate);
  const end = dayKey(dueDate);
  if (!start || !end) return null;
  const lo = start <= end ? start : end;
  const hi = start <= end ? end : start;
  if (hi < rangeStart || lo > rangeEnd) return null;

  const rawLeft = dateToX(lo, rangeStart, pxPerDay);
  const rawRight =
    dateToX(hi, rangeStart, pxPerDay) + Math.max(pxPerDay, 12);
  const left = Math.max(0, rawLeft);
  const right = Math.min(chartWidth, rawRight);
  const width = Math.max(Math.max(pxPerDay, 12), right - left);
  if (width <= 0 || left >= chartWidth) return null;
  return { left, width: Math.min(width, chartWidth - left) };
}

export function xToDate(
  x: number,
  rangeStart: string,
  pxPerDay: number
): string {
  const days = Math.round(x / pxPerDay);
  return addDays(rangeStart, days);
}

export interface GanttTick {
  date: string;
  label: string;
  x: number;
  major: boolean;
}

function monthYearLabel(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function monthDayYearLabel(d: Date): string {
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function buildTicks(
  rangeStart: string,
  rangeEnd: string,
  zoom: GanttZoom,
  pxPerDay: number
): GanttTick[] {
  const ticks: GanttTick[] = [];
  const start = parseDay(rangeStart);
  const end = parseDay(rangeEnd);
  const spansYears = start.getFullYear() !== end.getFullYear();

  if (zoom === "day") {
    const cursor = new Date(start);
    while (cursor <= end) {
      const iso = toIsoDay(cursor);
      const day = cursor.getDate();
      const isMonday = cursor.getDay() === 1;
      const isMonthStart = day === 1;
      ticks.push({
        date: iso,
        label: isMonthStart
          ? monthYearLabel(cursor)
          : isMonday
            ? spansYears
              ? monthDayYearLabel(cursor)
              : cursor.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })
            : String(day),
        x: dateToX(iso, rangeStart, pxPerDay),
        major: isMonthStart || isMonday,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return ticks;
  }

  if (zoom === "week") {
    const cursor = new Date(start);
    const day = cursor.getDay();
    const toMon = day === 0 ? -6 : 1 - day;
    cursor.setDate(cursor.getDate() + toMon);
    let lastMonth = -1;
    let lastYear = -1;
    while (cursor <= end) {
      const iso = toIsoDay(cursor);
      const monthChanged =
        cursor.getMonth() !== lastMonth || cursor.getFullYear() !== lastYear;
      ticks.push({
        date: iso,
        label: monthChanged
          ? monthYearLabel(cursor)
          : cursor.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            }),
        x: dateToX(iso, rangeStart, pxPerDay),
        major: monthChanged || cursor.getDate() <= 7,
      });
      lastMonth = cursor.getMonth();
      lastYear = cursor.getFullYear();
      cursor.setDate(cursor.getDate() + 7);
    }
    return ticks;
  }

  // Month zoom: one tick per calendar month in the project window (with year).
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cursor <= end) {
    const iso = toIsoDay(cursor);
    ticks.push({
      date: iso,
      label: monthYearLabel(cursor),
      x: dateToX(iso, rangeStart, pxPerDay),
      major: true,
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return ticks;
}

export function clampRange(
  start: string,
  end: string
): { start: string; end: string } {
  // Same-day is a valid 1-day task; only swap when end is before start.
  if (end < start) return { start, end: start };
  return { start, end };
}

/** Keep a date range inside an optional parent window (e.g. milestone). */
export function clampRangeToWindow(
  start: string,
  end: string,
  windowStart?: string | null,
  windowEnd?: string | null
): { start: string; end: string; clamped: boolean } {
  const lo = windowStart?.slice(0, 10) || null;
  const hi = windowEnd?.slice(0, 10) || null;
  let s = start.slice(0, 10);
  let e = end.slice(0, 10);
  const before = { start: s, end: e };
  if (lo && s < lo) s = lo;
  if (hi && s > hi) s = hi;
  if (lo && e < lo) e = lo;
  if (hi && e > hi) e = hi;
  if (e < s) e = s;
  const next = clampRange(s, e);
  return {
    ...next,
    clamped: next.start !== before.start || next.end !== before.end,
  };
}
