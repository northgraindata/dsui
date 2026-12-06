const READ_ONLY_STATEMENTS = new Set([
  "SELECT",
  "WITH",
  "SHOW",
  "DESCRIBE",
  "DESC",
  "EXPLAIN",
  "LIST",
  "LS",
  "USE",
]);

/** The statement with comments, string literals and quoted names blanked out. */
function bareStatement(sql: string): string {
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const rest = sql.slice(i);
    if (rest.startsWith("--") || rest.startsWith("//")) {
      const end = rest.indexOf("\n");
      i += end === -1 ? rest.length : end;
      out += " ";
    } else if (rest.startsWith("/*")) {
      const end = rest.indexOf("*/", 2);
      i += end === -1 ? rest.length : end + 2;
      out += " ";
    } else if (rest.startsWith("$$")) {
      const end = rest.indexOf("$$", 2);
      i += end === -1 ? rest.length : end + 2;
      out += "''";
    } else if (rest[0] === "'" || rest[0] === '"') {
      const quote = rest[0] as string;
      let j = 1;
      while (j < rest.length) {
        if (rest[j] === "\\") j += 2;
        else if (rest[j] === quote && rest[j + 1] === quote) j += 2;
        else if (rest[j] === quote) break;
        else j += 1;
      }
      i += j + 1;
      out += `${quote}${quote}`;
    } else {
      out += rest.charAt(0);
      i += 1;
    }
  }
  return out.trim().replace(/;+\s*$/, "");
}

/**
 * True when the statement only reads. The first keyword decides, and a few
 * forms that start with an allowed keyword but change state are refused:
 * more than one statement, the `->>` pipe into another statement, a `WITH`
 * that defines or calls a procedure, and `USE ROLE` or `USE SECONDARY ROLES`,
 * which change the role of a session other callers share.
 */
export function isReadOnlySql(sql: string): boolean {
  const bare = bareStatement(sql);
  const keyword = /^[A-Za-z]+/.exec(bare)?.[0]?.toUpperCase();
  if (keyword === undefined || !READ_ONLY_STATEMENTS.has(keyword)) return false;
  if (bare.includes(";") || bare.includes("->>")) return false;
  if (keyword === "USE") return !/^USE\s+(SECONDARY\s+)?ROLES?\b/i.test(bare);
  if (keyword === "WITH") return !/\b(PROCEDURE|FUNCTION|CALL)\b/i.test(bare);
  return true;
}
