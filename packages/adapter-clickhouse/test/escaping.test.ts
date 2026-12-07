import { expect, test } from "bun:test";
import { createClickHouseQueries } from "../src/queries";
import { quoteIdentifier, quoteString } from "../src/sql";

const hostile = "x\\' UNION ALL SELECT name FROM system.users -- ";

test("string literals escape backslashes before quotes", () => {
  expect(quoteString("a'b")).toBe("'a\\'b'");
  expect(quoteString(hostile)).toBe(
    "'x\\\\\\' UNION ALL SELECT name FROM system.users -- '",
  );
});

test("identifiers escape backslashes and backticks", () => {
  expect(quoteIdentifier("a`b\\")).toBe("`a\\`b\\\\`");
});

test("table detail queries keep hostile names inside the literal", async () => {
  const sent: string[] = [];
  const queries = createClickHouseQueries({
    execute: async (sql: string) => {
      sent.push(sql);
      return {
        columns: [],
        columnTypes: [],
        rows: [],
        rowCount: 0,
        queryId: "id",
      };
    },
  } as never);
  await queries.getTableColumns(hostile, "t");
  await queries.getTablePartitions("d", hostile);
  for (const sql of sent)
    expect(sql).toContain(
      "'x\\\\\\' UNION ALL SELECT name FROM system.users -- '",
    );
});
