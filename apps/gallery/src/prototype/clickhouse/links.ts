/*
 * Which query started which mutation. ClickHouse keeps no ID that the two
 * share, so they are matched on the table, the command and the time, and a
 * link is made only when exactly one fits. ClickHouse rewrites some commands,
 * such as a lightweight DELETE; those find no partner and get no link.
 */
import { type Execution, executions, patternByHash } from "./activity";
import { type Mutation, mutations } from "./ops";

/** A mutation is created while the statement that asks for it runs. */
const SLACK = 5_000;

function started(execution: Execution, mutation: Mutation) {
  const pattern = patternByHash.get(execution.hash);
  return Boolean(
    pattern?.kind === "Alter" &&
      pattern.tables.includes(mutation.table) &&
      pattern.sample.endsWith(mutation.command) &&
      Math.abs(Number(mutation.created) - Number(execution.at)) <= SLACK,
  );
}

const only = <T>(items: T[]) => (items.length === 1 ? items[0] : undefined);

export const mutationOf = (execution: Execution) =>
  only(mutations.filter((item) => started(execution, item)));

export const executionOf = (mutation: Mutation) =>
  only(executions.filter((item) => started(item, mutation)));
