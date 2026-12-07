import { expect, test } from "bun:test";
import { identityOf, keysOf } from "./record-identity";

const runs = {
  rowLink: { path: "/dags/:dagId", params: { dagId: "dagId" } },
  rowActions: [
    { label: "Retry", input: { dagId: "dagId", dagRunId: "dagRunId" } },
  ],
};

test("two runs of one DAG are different records", () => {
  expect(identityOf({ dagId: "a", dagRunId: "1" }, runs)).not.toBe(
    identityOf({ dagId: "a", dagRunId: "2" }, runs),
  );
});

test("a record keeps its identity while its values change", () => {
  const row = { dagId: "a", dagRunId: "1", state: "running" };
  expect(identityOf({ ...row, state: "failed" }, runs)).toBe(
    identityOf(row, runs),
  );
});

test("a table that links nowhere has none to give", () => {
  expect(identityOf({ dagId: "a" }, {})).toBe("");
});

test("rows nothing tells apart still get keys of their own", () => {
  const keys = keysOf([{ dagId: "a" }, { dagId: "a" }, { dagId: "b" }], {
    rowLink: { path: "/dags/:dagId", params: { dagId: "dagId" } },
  });
  expect(new Set(keys).size).toBe(3);
});
