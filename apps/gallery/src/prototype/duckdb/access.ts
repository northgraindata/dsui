/* What the gallery's switches ask of this prototype. */
const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

export const broken = stored("dsui-prototype-failing") !== "none";

/** The adapter's connection methods that change what the pages can show. */
export type Connection = "file" | "memory" | "quack";
const wanted = stored("dsui-prototype-duckdb-connection");
export const connection: Connection =
  wanted === "memory" || wanted === "quack" ? wanted : "file";
