import { notify } from "@northgraindata/dsui-ui";

export function bytes(size: number) {
  if (size < 1024) return `${size} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = size / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function stamp(value: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const minutes = Math.round((Date.now() - date.getTime()) / 60_000);
  if (minutes >= 0 && minutes < 1) return "just now";
  if (minutes >= 1 && minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours >= 1 && hours < 24) return `${hours}h ago`;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function exact(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "medium",
    hour12: false,
  });
}

export const nameOf = (key: string) => {
  const parts = key.replace(/\/$/, "").split("/");
  const last = parts.at(-1) ?? key;
  return key.endsWith("/") ? `${last}/` : last;
};

export const parentOf = (key: string) => key.replace(/[^/]+\/?$/, "");

export const folderPath = (bucket: string, prefix: string, key?: string) => {
  const query = new URLSearchParams();
  if (prefix) query.set("prefix", prefix);
  if (key) query.set("key", key);
  const qs = query.toString();
  return `/buckets/${encodeURIComponent(bucket)}${qs ? `?${qs}` : ""}`;
};

/** Reads `s3://bucket/some/key`, an ARN, or a key in the current bucket. */
export function parseLocation(text: string, current: string) {
  const trimmed = text.trim().replace(/^arn:aws:s3:::/, "s3://");
  const absolute = trimmed.match(/^s3a?n?:\/\/([^/]+)\/?(.*)$/);
  const bucket = absolute?.[1] ?? current;
  const key = (absolute ? (absolute[2] ?? "") : trimmed).replace(/^\//, "");
  return { bucket, key };
}

export function copyText(text: string, what: string) {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success(`${what} copied`, { description: text }),
    () =>
      notify.error(`Could not copy the ${what.toLowerCase()}`, {
        description: "The browser did not allow access to the clipboard.",
      }),
  );
}
