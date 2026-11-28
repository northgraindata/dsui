/*
 * A Quack connection attaches the server as a catalog, but DuckDB's catalog
 * functions and table names do not work through it. So every statement is
 * sent to the server and run there, where it behaves as in a local database.
 */

/** A name the local catalog gives the attached server. */
export const QUACK_ALIAS = "remote";

export type SqlValue = string | number | boolean | null;

/** A standard SQL string: a quote is doubled and a backslash means itself. */
const text = (value: string) => `'${value.replace(/'/g, "''")}'`;

const literal = (value: SqlValue) => {
  if (value === null) return "NULL";
  return typeof value === "string" ? text(value) : String(value);
};

/** Quoted text, quoted names and comments, in which `?` is not a parameter. */
const OPAQUE_OR_PARAMETER = /'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\?/g;

/**
 * Writes values into the statement, because a statement sent to the server
 * cannot carry parameters beside it.
 */
export function bind(sql: string, values: readonly SqlValue[] = []): string {
  if (!values.length) return sql;
  let next = 0;
  const bound = sql.replace(OPAQUE_OR_PARAMETER, (token) => {
    if (token !== "?") return token;
    const value = values[next++];
    if (value === undefined) throw new Error("A SQL parameter has no value");
    return literal(value);
  });
  if (next !== values.length)
    throw new Error("A SQL value has no parameter to go in");
  return bound;
}

/** The local statement that runs `sql` on the server and returns its rows. */
export const onServer = (sql: string, values?: readonly SqlValue[]) =>
  `FROM ${QUACK_ALIAS}.query(${text(bind(sql, values))})`;
