import { describe, expect, test } from "bun:test";
import { createDuckDbClient, secretOptions } from "./duckdb-client.js";
import { bind, onServer } from "./quack.js";

describe("statements sent to a Quack server", () => {
  test("writes values in as literals", () => {
    expect(bind("a = ? AND b = ? AND c = ?", ["it's", 2, null])).toBe(
      "a = 'it''s' AND b = 2 AND c = NULL",
    );
  });

  test("keeps backslashes as they are", () => {
    expect(bind("a = ?", ["x\\y"])).toBe("a = 'x\\y'");
  });

  test("leaves question marks in text, names and comments alone", () => {
    expect(bind(`'?' "?" -- ?\n ?`, [true])).toBe(`'?' "?" -- ?\n true`);
  });

  test("refuses a count that does not match", () => {
    expect(() => bind("? ?", [1])).toThrow("no value");
    expect(() => bind("?", [1, 2])).toThrow("no parameter");
  });

  test("quotes the whole statement once", () => {
    expect(onServer("SELECT 'a' AS \"b\"")).toBe(
      `FROM remote.query('SELECT ''a'' AS "b"')`,
    );
  });

  test("does not read a statement without values for parameters", () => {
    expect(onServer("SELECT ?")).toBe("FROM remote.query('SELECT ?')");
  });
});

describe("the client", () => {
  test("separates the options of a secret with commas", () => {
    expect(secretOptions("S3", ["KEY_ID 'a'", "SECRET 'b'"])).toBe(
      "(TYPE S3, KEY_ID 'a', SECRET 'b')",
    );
  });

  test("reports the engine's version", async () => {
    const client = createDuckDbClient({ method: "memory" });
    try {
      expect(await client.version()).toStartWith("v");
    } finally {
      client.dispose();
    }
  });
});
