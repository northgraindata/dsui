import { SshError } from "./errors.js";

export const toBase64 = (text: string): string =>
  Buffer.from(text, "utf8").toString("base64");

export const fromBase64 = (text: string): string =>
  Buffer.from(text, "base64").toString("utf8");

/** Splits `@@name` delimited script output into named sections. */
export function sections(output: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  let current: string[] | undefined;
  for (const line of output.split("\n")) {
    if (line.startsWith("@@")) {
      current = [];
      result.set(line.slice(2).trim(), current);
    } else if (current && line !== "") current.push(line);
  }
  return result;
}

/** `key=value` lines; the value may itself contain `=`. */
export function pairs(lines: readonly string[] = []): Record<string, string> {
  return Object.fromEntries(
    lines.flatMap((line) => {
      const at = line.indexOf("=");
      return at > 0 ? [[line.slice(0, at), line.slice(at + 1)]] : [];
    }),
  );
}

export function remoteFailure(code: number, stderr: string): SshError {
  const detail = stderr.trim().slice(-500);
  return new SshError(
    "SSH_REMOTE_ERROR",
    detail || `the command exited with status ${code}`,
  );
}
