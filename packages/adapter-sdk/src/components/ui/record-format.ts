/* Times as a list of records shows them, in the reader's own settings. */
import type { DisplayPreferences } from "./preferences";

type Settings = Pick<DisplayPreferences, "timeZone" | "clock">;

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

function parts(date: Date, settings: Settings) {
  const read = new Intl.DateTimeFormat("en-US", {
    ...(settings.timeZone === "browser" ? {} : { timeZone: settings.timeZone }),
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: settings.clock === "12h" ? "h12" : "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    read.find((item) => item.type === type)?.value ?? "";
  const [year, month, day] = [part("year"), part("month"), part("day")].map(
    Number,
  ) as [number, number, number];
  return {
    year,
    month,
    day,
    /** Days since 1970 on the reader's calendar. */
    number: Date.UTC(year, month - 1, day) / 86_400_000,
    time: (seconds: boolean) =>
      `${part("hour")}:${part("minute")}${seconds ? `:${part("second")}` : ""}${part("dayPeriod") ? ` ${part("dayPeriod")}` : ""}`,
  };
}

const NEAR: Record<number, string> = {
  [-1]: "Yesterday",
  0: "Today",
  1: "Tomorrow",
};

/** "Today 13:02", or the date for days further away. */
export function shortStamp(
  value: string,
  settings: Settings,
  now = new Date(),
  seconds = false,
): string {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "-";
  const when = parts(date, settings);
  const today = parts(now, settings);
  const day =
    NEAR[when.number - today.number] ??
    `${when.day} ${MONTHS[when.month - 1]}${when.year === today.year ? "" : ` ${when.year}`}`;
  return `${day} ${when.time(seconds)}`;
}

/** The heading of a day's records: "Today", "Yesterday" or the date. */
export function dayLabel(value: string, settings: Settings, now = new Date()) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "-";
  const when = parts(date, settings);
  const today = parts(now, settings);
  return (
    NEAR[when.number - today.number] ??
    `${when.day} ${MONTHS[when.month - 1]}${when.year === today.year ? "" : ` ${when.year}`}`
  );
}

/** The time of day alone, for records under a day's heading. */
export function timeOfDay(value: string, settings: Settings) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "-";
  return parts(date, settings).time(false);
}

const two = (value: number) => String(value).padStart(2, "0");

/** `00:05:26`, or `0.4s` where the clock would read as nothing. */
export const exactDuration = (ms: number) =>
  ms < 1000 ? `${(ms / 1000).toFixed(1)}s` : clockDuration(ms);

export function clockDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "-";
  const total = Math.round(ms / 1000);
  return `${two(Math.floor(total / 3600))}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
}

/** "45 s", "3 min" or "1 h 5 min", for a value read at a glance. */
export function roughDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
