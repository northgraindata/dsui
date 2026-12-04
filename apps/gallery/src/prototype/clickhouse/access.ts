/* What the gallery's switches ask of this prototype. */
const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

export const broken = stored("dsui-prototype-failing") !== "none";
/** The connection's own `readOnly` option: DSUI then refuses every change. */
export const readOnly =
  stored("dsui-prototype-clickhouse-writes") === "readonly";
export const READ_ONLY = "This connection is configured read-only.";
