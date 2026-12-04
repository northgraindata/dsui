import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { PostgreSQLContext } from "../context.js";
import {
  activity,
  sessionDetail,
  sessionsPage,
} from "../resources/activity.js";
import {
  longestSessions,
  overviewIssues,
  overviewMetrics,
} from "../resources/overview.js";

const pidInput = z.object({ pid: z.coerce.number().int().positive() });

const invalidateActivity = (ctx: ActionRuntimeContext) => {
  ctx.invalidate(activity);
  ctx.invalidate(sessionsPage);
  ctx.invalidate(sessionDetail);
  ctx.invalidate(overviewIssues);
  ctx.invalidate(overviewMetrics);
  ctx.invalidate(longestSessions);
};

export const cancelQuery = defineAction({
  id: "cancel-query",
  input: pidInput,
  run: async ({ pid }, ctx: PostgreSQLContext & ActionRuntimeContext) => {
    ctx.signal?.throwIfAborted();
    const cancelled = await ctx.client.cancelQuery(pid);
    invalidateActivity(ctx);
    return { pid, cancelled };
  },
});

export const terminateSession = defineAction({
  id: "terminate-session",
  input: pidInput,
  run: async ({ pid }, ctx: PostgreSQLContext & ActionRuntimeContext) => {
    ctx.signal?.throwIfAborted();
    const terminated = await ctx.client.q.terminateSession(pid);
    invalidateActivity(ctx);
    return { pid, terminated };
  },
});
