import { describe, expect, test } from "bun:test";
import { isReadOnlySql } from "./read-only";

describe("isReadOnlySql", () => {
  test("allows reads, including keywords inside strings and comments", () => {
    for (const sql of [
      "SELECT 1",
      "  -- note\nselect * from t;",
      "WITH a AS (SELECT 1) SELECT * FROM a",
      "SHOW TABLES",
      "DESCRIBE TABLE t",
      "USE WAREHOUSE w",
      "SELECT 'delete; drop' AS note, \"call\" FROM t",
      "SELECT $$a; b$$",
    ])
      expect(isReadOnlySql(sql)).toBe(true);
  });

  test("refuses writes and the forms that start like a read", () => {
    for (const sql of [
      "DELETE FROM t",
      "SELECT 1; DELETE FROM t",
      "SHOW TABLES ->> DELETE FROM t",
      "WITH p AS PROCEDURE() RETURNS VARCHAR LANGUAGE SQL AS $$ BEGIN DELETE FROM t; RETURN 'x'; END $$ CALL p()",
      "USE ROLE SYSADMIN",
      "use secondary roles all",
      "",
    ])
      expect(isReadOnlySql(sql)).toBe(false);
  });
});
