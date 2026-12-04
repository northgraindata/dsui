/** Shared formatting helpers for ClickHouse views. */

const UNITS = [
  [1024 ** 4, "TiB"],
  [1024 ** 3, "GiB"],
  [1024 ** 2, "MiB"],
  [1024, "KiB"],
] as const;

export function bytes(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value))
    return "—";
  if (value === 0) return "0 B";
  const match = UNITS.find(([size]) => value >= size);
  if (!match) return `${Math.round(value)} B`;
  const amount = value / match[0];
  return `${amount >= 100 ? Math.round(amount) : amount.toFixed(1)} ${match[1]}`;
}

export function millis(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
  if (ms < 3_600_000) {
    const minutes = Math.floor(ms / 60_000);
    const seconds = Math.round((ms % 60_000) / 1000);
    return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.round((ms % 3_600_000) / 60_000);
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function compactCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value))
    return "—";
  if (value < 10_000) return Math.round(value).toLocaleString("en-US");
  const match = (
    [
      [1e12, "T"],
      [1e9, "B"],
      [1e6, "M"],
      [1e3, "K"],
    ] as const
  ).find(([size]) => value >= size);
  if (!match) return Math.round(value).toLocaleString("en-US");
  const amount = value / match[0];
  return `${amount < 100 ? amount.toFixed(1) : Math.round(amount)} ${match[1]}`;
}

export function ratioLabel(uncompressed: number, compressed: number): string {
  if (!compressed || !uncompressed) return "—";
  const r = uncompressed / compressed;
  return `${r >= 10 ? r.toFixed(1) : r.toFixed(2)}×`;
}

export function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
