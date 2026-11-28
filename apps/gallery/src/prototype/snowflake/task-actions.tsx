/* What can be done to a task, the same on its row and on its page. */
import { Change } from "./parts";
import { graphOf, type Task, tasks } from "./pipeline-data";

export const resultOf: Record<Task["result"], [tone: string, label: string]> = {
  SUCCEEDED: ["success", "Succeeded"],
  FAILED: ["failed", "Failed"],
  SKIPPED: ["skipped", "Skipped"],
  EXECUTING: ["running", "Running"],
};

/** One tone and label for a task: a suspension matters more than its run. */
export function stateOf(item: Task): [tone: string, label: string] {
  if (item.suspendedByFailures) return ["failed", "Suspended after failures"];
  if (item.state === "suspended") return ["none", "Suspended"];
  return resultOf[item.result];
}

export const rootOf = (graph: string) =>
  tasks.find((item) => item.graph === graph && !item.deps.length) as Task;

export const failedIn = (graph: string) =>
  graphOf(graph).some((item) => item.result === "FAILED");

export function TaskActions({
  item,
  iconOnly,
}: {
  item: Task;
  iconOnly?: boolean;
}) {
  const root = !item.deps.length;
  return (
    <>
      {item.state === "suspended" ? (
        <Change
          iconOnly={iconOnly}
          icon="play"
          label="Resume task"
          title={`Resume ${item.name}?`}
          description="It runs on its schedule again."
        />
      ) : (
        <Change
          iconOnly={iconOnly}
          icon="pause"
          label="Suspend task"
          title={`Suspend ${item.name}?`}
          description="It no longer runs until it is resumed."
        />
      )}
      {(root || item.result === "FAILED") && failedIn(item.graph) ? (
        <Change
          iconOnly={iconOnly}
          icon="retry"
          label="Retry failed"
          title={`Retry the last run of ${rootOf(item.graph).name}?`}
          description={`Runs the graph again from the tasks that failed, on its warehouses, which uses credits. Snowflake allows it for 14 days.`}
        />
      ) : null}
      {root ? (
        <Change
          iconOnly={iconOnly}
          icon="bolt"
          label="Execute task"
          title={`Execute ${item.name} now?`}
          description={`Starts a run on ${item.warehouse}, which uses credits.`}
        />
      ) : null}
    </>
  );
}
