/** `dbt build --select x`, as one would type it. */
export const commandLine = (run: {
  command: string;
  select?: string;
  target?: string;
  fullRefresh?: boolean;
}) =>
  [
    "dbt",
    run.command,
    run.select ? `--select ${run.select}` : "",
    run.target ? `--target ${run.target}` : "",
    run.fullRefresh ? "--full-refresh" : "",
  ]
    .filter(Boolean)
    .join(" ");
