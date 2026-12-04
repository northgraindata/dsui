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
 * `no-usage`: a role without imported privileges on the SNOWFLAKE database
 * cannot read `ACCOUNT_USAGE`. `readonly`: the connection's `readOnly` option.
 */
export type Access = "full" | "no-usage" | "readonly";
const wanted = stored("dsui-prototype-snowflake-access");
export const access: Access =
  wanted === "no-usage" || wanted === "readonly" ? wanted : "full";
export const readOnly = access === "readonly";
export const READ_ONLY = "This connection is configured read-only.";
