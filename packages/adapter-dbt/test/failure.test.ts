import { expect, test } from "bun:test";
import { failureOf } from "../src/failure";

const result = { command: "test", exitCode: 1, stdout: "", stderr: "" };

test("quotes what dbt said on stdout, without colors and times", () => {
  expect(
    failureOf({
      ...result,
      stdout: [
        "10:42:01  Running with dbt=1.12.7",
        "10:42:02  \u001b[31mFailure in test assert_positive\u001b[0m",
        "10:42:02    Got 1 result, configured to fail if != 0",
        "10:42:02  Done. PASS=0 WARN=0 ERROR=1 SKIP=0 TOTAL=1",
      ].join("\n"),
    }),
  ).toBe(
    "Failure in test assert_positive\nGot 1 result, configured to fail if != 0\nDone. PASS=0 WARN=0 ERROR=1 SKIP=0 TOTAL=1",
  );
});

test("prefers stderr, and falls back to the exit code", () => {
  expect(failureOf({ ...result, stderr: "dbt: not found\n" })).toBe(
    "dbt: not found",
  );
  expect(failureOf(result)).toBe("dbt test failed with exit code 1");
});
