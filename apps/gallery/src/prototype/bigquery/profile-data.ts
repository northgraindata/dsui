/*
 * A job's execution stages, invented from its text and named the way
 * `query_plan` names them. BigQuery has no plan before a run: stages exist
 * only for a job that started.
 */
import { bytes, count, millis } from "../shared/format";
import type { Operator, Profile } from "../shared/profile";
import { items } from "./catalog-data";
import type { Job } from "./data";

export const namesIn = (sql: string) =>
  [...sql.matchAll(/\b(?:from|join|using)\s+`?([\w-]+(?:\.[\w-]+)+)`?/gi)].map(
    (match) => match[1] ?? "",
  );

export const findItem = (name: string) =>
  items.find((item) => item.key === name || item.key.endsWith(`.${name}`));

export function profileOf(job: Job): Profile | undefined {
  const scans = namesIn(job.sql).flatMap((name, at): Operator[] => {
    const item = findItem(name);
    return item
      ? [
          {
            id: `input-${at}`,
            name: `S0${at}: Input`,
            detail: `${item.dataset}.${item.name}`,
            inputs: [],
            rows: item.rows ?? 100_000,
            ms: job.slotMs * (at ? 0.12 : 0.46),
            warning:
              !at && job.advice?.startsWith("Reads every partition")
                ? "All partitions read"
                : undefined,
            facts: [["Records read", count(item.rows ?? 100_000)]],
          },
        ]
      : [];
  });
  const [first, ...others] = scans;
  if (!first) return;
  let top: Operator = first;
  let stage = scans.length;
  const add = (name: string, detail: string, rows: number, share: number) => {
    const id = `S0${stage++}`;
    top = {
      id,
      name: `${id}: ${name}`,
      detail,
      rows,
      ms: job.slotMs * share,
      inputs: name === "Join+" ? [top, ...others] : [top],
    };
  };
  if (others.length) add("Join+", "matches the inputs", first.rows ?? 0, 0.24);
  if (/\bgroup\s+by\b|\bcount\(|\bsum\(/i.test(job.sql))
    add("Aggregate", "groups and sums", job.rows, 0.14);
  add("Output", "writes the result", job.rows, 0.04);
  return {
    root: top,
    breakdown: [
      ["Waiting for slots", 0.08],
      ["Reading", 0.47],
      ["Computing", 0.36],
      ["Writing", 0.09],
    ],
    statistics: [
      ["Elapsed", millis(job.ms)],
      ["Slot time", millis(job.slotMs)],
      ["Average slots", String(Math.max(1, Math.round(job.slotMs / job.ms)))],
      ["Bytes processed", bytes(job.processed)],
      ["Shuffled to disk", "Nothing"],
      ["Rows returned", count(job.rows)],
    ],
  };
}
