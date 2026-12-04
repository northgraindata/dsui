import { expect, test } from "bun:test";
import { stepDetail, stepOf } from "./activity";

const services = [{ id: "warehouse", name: "Warehouse" }];
const tool = {
  id: "1",
  name: "query_resource",
  input: { serviceId: "warehouse", resourceId: "table-preview" },
  status: "completed" as const,
};

test("a step names what was done and where", () => {
  expect(stepOf(tool, services)).toEqual({
    title: "Read table preview from Warehouse",
    result: "",
    serviceId: "warehouse",
  });
  expect(
    stepOf(
      {
        ...tool,
        name: "execute_action",
        input: { serviceId: "warehouse", actionId: "delete-rows" },
        status: "error",
      },
      services,
    ),
  ).toMatchObject({
    title: "Delete rows on Warehouse",
    result: "Failed",
  });
});

test("an opened step shows what was asked and what came back, kept short", () => {
  expect(stepDetail({ ...tool, output: "one row" })).toContain("one row");
  expect(stepDetail({ ...tool, output: "x".repeat(9000) }).length).toBeLessThan(
    4010,
  );
});

test("a waiting step says so", () => {
  expect(stepOf({ ...tool, status: "waiting" }, services).result).toBe(
    "Waiting for you",
  );
});
