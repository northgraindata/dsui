const two = (value: number) => String(value).padStart(2, "0");
const month = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

function dayLabel(at: Date) {
  const now = new Date();
  const days = Math.round(
    (new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) /
      86_400_000,
  );
  if (days === 0) return "Today";
  if (days === -1) return "Yesterday";
  const year =
    at.getFullYear() === now.getFullYear() ? "" : ` ${at.getFullYear()}`;
  return `${at.getDate()} ${month[at.getMonth()]}${year}`;
}

const write = (value: string, seconds: boolean) => {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return value;
  return `${dayLabel(at)} ${two(at.getHours())}:${two(at.getMinutes())}${seconds ? `:${two(at.getSeconds())}` : ""}`;
};

/** "Today 13:05". */
export const stamp = (value: string) => write(value, false);
export const stampSeconds = (value: string) => write(value, true);
