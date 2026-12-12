/* What the gallery's switches ask of this prototype. */
const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

export const broken = stored("dsui-prototype-failing") !== "none";

/**
 * `own-jobs`: a role without `bigquery.jobs.listAll` sees only its own jobs.
 * `readonly`: the connection's `readOnly` option.
 */
export type Access = "full" | "own-jobs" | "readonly";
const wanted = stored("dsui-prototype-bigquery-access");
export const access: Access =
  wanted === "own-jobs" || wanted === "readonly" ? wanted : "full";
export const readOnly = access === "readonly";
export const READ_ONLY = "This connection is configured read-only.";

/** How the project pays for compute: per byte read, or for reserved slots. */
export type Pricing = "on-demand" | "reservations";
export const pricing: Pricing =
  stored("dsui-prototype-bigquery-pricing") === "reservations"
    ? "reservations"
    : "on-demand";
export const onDemand = pricing === "on-demand";
