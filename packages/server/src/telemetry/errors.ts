import { adapterBucket } from "./index";

/** The faults telemetry counts. Fixed names, so nothing a user typed can leak in. */
export type ErrorCategory =
  | "action_failed"
  | "adapter_load_failed"
  | "resource_query_failed"
  | "unhandled_error";

export type ErrorCounter = {
  /** Counts one fault; a built-in adapter is named, any other is "other". */
  record(category: ErrorCategory, adapterId?: string): void;
  /** Current aggregate, without clearing it before a report is accepted. */
  snapshot(): Record<string, number>;
  /** Removes only the counts included in a successfully accepted report. */
  acknowledge(reported: Record<string, number>): void;
};

/**
 * Counts faults by category and built-in adapter. No message, stack trace, id
 * or path is kept: those can carry hostnames and credentials, so only how
 * often something failed leaves the process.
 */
export function createErrorCounter(): ErrorCounter {
  const counts = new Map<string, number>();
  return {
    record(category, adapterId) {
      const key = adapterId
        ? `${category}.${adapterBucket(adapterId)}`
        : category;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    },
    snapshot() {
      return Object.fromEntries(counts);
    },
    acknowledge(reported) {
      for (const [key, count] of Object.entries(reported)) {
        const remaining = (counts.get(key) ?? 0) - count;
        if (remaining > 0) counts.set(key, remaining);
        else counts.delete(key);
      }
    },
  };
}
