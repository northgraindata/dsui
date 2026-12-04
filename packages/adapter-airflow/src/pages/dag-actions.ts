import { pauseDag, triggerDag, unpauseDag } from "../actions/dags.js";
import { confirmations } from "../confirmations.js";

/** What each DAG row offers. */
export const dagActions = [
  {
    label: "Pause",
    icon: "pause",
    action: pauseDag,
    input: { dagId: "dagId" },
    confirmation: confirmations.pause,
    when: { field: "isPaused", equals: false },
  },
  {
    label: "Unpause",
    icon: "play",
    action: unpauseDag,
    input: { dagId: "dagId" },
    confirmation: confirmations.unpause,
    when: { field: "isPaused", equals: true },
  },
  {
    label: "Trigger",
    icon: "bolt",
    variant: "primary" as const,
    action: triggerDag,
    input: { dagId: "dagId" },
    confirmation: confirmations.trigger,
    successLink: {
      path: "/dags/:dagId?tab=graph&runId=:dagRunId",
      params: { dagId: "dagId", dagRunId: "dagRunId" },
    },
  },
];
