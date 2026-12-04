const clock = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

/** "Today 05:12", "Yesterday 23:56" or "Nov 3 08:00". */
export function stamp(value: string): string {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return value;
  const days = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) /
      86_400_000,
  );
  const label =
    days === 0 ? "Today" : days === 1 ? "Yesterday" : day.format(at);
  return `${label} ${clock.format(at)}`;
}
