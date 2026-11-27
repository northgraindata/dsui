/* The three ways the adapter connects, which differ in what they can do. */
export type Mode = "cloud" | "local" | "push";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const wanted = stored("dsui-prototype-dbt-mode");
export const mode: Mode =
  wanted === "local" || wanted === "push" ? wanted : "cloud";

export const modeNames: Record<Mode, string> = {
  cloud: "dbt Cloud",
  local: "dbt Local",
  push: "dbt Core (push)",
};
