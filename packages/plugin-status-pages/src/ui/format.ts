export function percent(value: number | null, digits = 2): string {
  if (value === null) return "-";
  if (value >= 100) return "100%";
  // 99.999 must not round up to a flat 100: that would claim perfection.
  const floored = Math.floor(value * 10 ** digits) / 10 ** digits;
  return `${floored.toFixed(digits)}%`;
}

export const pagePath = {
  overview: "overview",
  statusPages: "overview",
  statusPage: (slug: string) => `pages/${encodeURIComponent(slug)}`,
};
