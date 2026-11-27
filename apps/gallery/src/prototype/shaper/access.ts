/*
 * What the connection holds. Shaper accepts an API key and a signed-in user for
 * different things, so each way of connecting can do different things.
 */
export type Access = "both" | "key" | "user";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const wanted = stored("dsui-prototype-shaper-access");
export const access: Access =
  wanted === "key" || wanted === "user" ? wanted : "both";
export const broken = stored("dsui-prototype-failing") !== "none";

/** Run now, folders, sharing, users and keys. An API key is refused. */
export const hasUser = access !== "key";
/** `/api/sql` and downloading its result. A signed-in user is refused. */
export const hasKey = access !== "user";

export const NEEDS_USER = "Needs a Shaper user in the connection.";
