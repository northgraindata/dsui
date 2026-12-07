import type { TableProps } from "../primitives/table";

/**
 * What tells one record from another: the fields its link and actions are
 * given. Two runs of one DAG share a link but not these.
 */
export function identityOf(
  row: Record<string, unknown>,
  { rowLink, rowActions = [] }: Pick<TableProps, "rowLink" | "rowActions">,
): string {
  const fields = [
    ...(rowLink?.field ? [rowLink.field] : []),
    ...Object.values(rowLink?.params ?? {}),
    ...rowActions.flatMap((spec) => Object.values(spec.input ?? {})),
  ];
  return [...new Set(fields)].map((field) => String(row[field])).join("\u0000");
}

/**
 * A key for each row. Rows nothing tells apart, such as two events of one
 * DAG, are numbered in the order they come.
 */
export function keysOf(
  rows: readonly Record<string, unknown>[],
  props: Pick<TableProps, "rowLink" | "rowActions">,
): string[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const identity = identityOf(row, props);
    const before = seen.get(identity) ?? 0;
    seen.set(identity, before + 1);
    return `${identity}\u0001${before}`;
  });
}
