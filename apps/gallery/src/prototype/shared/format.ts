export const bytes = (value: number) => {
  const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${unit && size < 100 ? size.toFixed(1) : Math.round(size)} ${units[unit]}`;
};

/** Row counts the way ClickHouse itself reads them out. */
export const count = (value: number) => {
  if (value < 10_000) return value.toLocaleString("en");
  const units: [number, string][] = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  const [size, unit] = units.find(([size]) => value >= size) ?? [1, ""];
  const short = value / size;
  return `${short < 100 ? short.toFixed(1) : Math.round(short)} ${unit}`;
};

export const millis = (ms: number) => {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
  if (ms < 3_600_000)
    return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
  return `${Math.floor(ms / 3_600_000)}h ${Math.round((ms % 3_600_000) / 60_000)}m`;
};

export const ratio = (uncompressed: number, compressed: number) =>
  compressed ? uncompressed / compressed : 0;
export const times = (value: number) =>
  value ? `${value < 10 ? value.toFixed(1) : Math.round(value)}×` : "";

/** The same pseudo-random number for the same text, so every screen agrees. */
export const seeded = (text: string) => {
  let state = 2166136261;
  for (const char of text)
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    state ^= state >>> 16;
    return (state >>> 0) / 4294967296;
  };
};
