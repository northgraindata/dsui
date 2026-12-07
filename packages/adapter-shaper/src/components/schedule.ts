/** Splits SQL into statements, without breaking on `;` inside strings. */
export function statementsOf(sql: string): string[] {
  return (sql.match(/(?:'(?:[^']|'')*'|--[^\n]*|[^';-]|-)+/g) ?? [])
    .map((statement) => statement.trim())
    .filter(Boolean);
}

/** The statement that tells Shaper when the task runs next. */
export function scheduleOf(sql: string): string | undefined {
  return statementsOf(sql).find((statement) =>
    /::\s*schedule\b/i.test(statement.replace(/--[^\n]*/g, "")),
  );
}
