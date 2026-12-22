/* Each report kind answers in its own shape; this makes rows out of them. */

export type Row = Record<string, unknown>;

export interface Grid {
  columns: string[];
  rows: Row[];
}

const isRecord = (value: unknown): value is Row =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** A time in seconds or milliseconds, as a day. */
export function day(value: unknown): unknown {
  if (typeof value !== "number") return value;
  const date = new Date(value < 1e12 ? value * 1000 : value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

const cell = (value: unknown) =>
  value !== null && typeof value === "object" ? JSON.stringify(value) : value;

/** SQL's `{ columns, rows }`, with repeated column names kept apart. */
export function sqlGrid(report: unknown): Grid | undefined {
  if (!isRecord(report)) return undefined;
  const { columns, rows } = report;
  if (!Array.isArray(columns) || !Array.isArray(rows)) return undefined;
  const names: string[] = [];
  for (const column of columns) {
    if (!isRecord(column) || typeof column.name !== "string") return undefined;
    let name = column.name;
    for (let at = 2; names.includes(name); at++) name = `${column.name}_${at}`;
    names.push(name);
  }
  return {
    columns: names,
    rows: rows.map((row) =>
      Object.fromEntries(
        names.map((name, at) => [name, Array.isArray(row) ? row[at] : null]),
      ),
    ),
  };
}

const segmentsOf = (report: unknown): unknown[] =>
  isRecord(report) && Array.isArray(report.segments) ? report.segments : [];

export function kpiRows(report: unknown): Row[] {
  const segments = segmentsOf(report);
  return segments.flatMap((segment, at) =>
    (Array.isArray(segment) ? segment : []).filter(isRecord).map((entry) => ({
      ...(segments.length > 1 ? { segment: at + 1 } : {}),
      ...Object.fromEntries(
        Object.entries(entry)
          // The retention and conversion curves have their own page.
          .filter(([, value]) => !Array.isArray(value))
          .map(([key, value]) => [key, key === "date" ? day(value) : value]),
      ),
    })),
  );
}

const SHOWN_DAYS = [0, 1, 3, 7, 14, 30];

/** Users of each registration day who returned on the days after it. */
export function retentionRows(report: unknown): Row[] {
  return segmentsOf(report).flatMap((segment) => {
    if (!isRecord(segment) || !isRecord(segment.absolute)) return [];
    const cohorts = segment.absolute.regDayCohort;
    if (!Array.isArray(cohorts)) return [];
    return cohorts.filter(isRecord).map((cohort) => {
      const users = Array.isArray(cohort.usersPerDay) ? cohort.usersPerDay : [];
      return {
        registered: day(cohort.regDate),
        ...Object.fromEntries(
          SHOWN_DAYS.map((at) => [`day_${at}`, users[at] ?? null]),
        ),
      };
    });
  });
}

/** Every value of an answer of no known shape, by where it sits. */
function paths(value: unknown, path: string): Row[] {
  if (Array.isArray(value))
    return value.flatMap((entry, at) => paths(entry, `${path}[${at}]`));
  if (isRecord(value))
    return Object.entries(value).flatMap(([key, entry]) =>
      paths(entry, path ? `${path}.${key}` : key),
    );
  return [{ field: path || "result", value }];
}

/** Keewano refuses a longer statement or script. */
export const MAX_TEXT = 16 * 1024;

const MAX_ROWS = 5_000;

export function grid(report: unknown): Grid {
  const found = sqlGrid(report);
  if (found) return found;
  const list = isRecord(report) && "result" in report ? report.result : report;
  const rows = (
    Array.isArray(list) && list.every(isRecord)
      ? list.map((entry) =>
          Object.fromEntries(
            Object.entries(entry).map(([key, value]) => [key, cell(value)]),
          ),
        )
      : list === null || list === undefined
        ? []
        : paths(list, "")
  ).slice(0, MAX_ROWS);
  return { columns: [...new Set(rows.flatMap(Object.keys))], rows };
}
