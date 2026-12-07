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
 * What the connected role and server allow. A role without `pg_read_all_stats`
 * sees other sessions but not their statements; `pg_stat_statements` exists
 * only where the server preloads it and the database creates it.
 */
export type Access = "monitor" | "limited" | "no-statements";
const wanted = stored("dsui-prototype-postgresql-access");
export const access: Access =
  wanted === "limited" || wanted === "no-statements" ? wanted : "monitor";
