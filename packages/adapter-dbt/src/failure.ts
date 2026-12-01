/** The lines of dbt's output that say what went wrong, and the summary. */
const TELLING =
  /(Failure in |Error in |Compilation Error|Database Error|Runtime Error|Parsing Error|Got \d+ results?|Done\. PASS=)/;

/**
 * Why a local command failed. dbt writes this to stdout, so stderr is usually
 * empty and the exit code alone says nothing.
 */
export function failureOf(result: {
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}): string {
  if (result.stderr.trim()) return result.stderr.trim();
  const lines = result.stdout
    // Terminal colors and dbt's timestamps say nothing about the failure.
    // biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI colors
    .replace(/\u001b\[[0-9;]*m/g, "")
    .split("\n")
    .map((line) => line.replace(/^\s*\d{2}:\d{2}:\d{2}\s*/, "").trim());
  const told = lines.filter((line) => TELLING.test(line));
  return told.length
    ? told.slice(-6).join("\n")
    : `dbt ${result.command} failed with exit code ${result.exitCode}`;
}
