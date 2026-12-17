import {
  healthReport,
  reachabilityCheck,
} from "@northgraindata/dsui-adapter-sdk";
import type { CoolifyContext } from "./context.js";

export async function coolifyHealth(ctx: CoolifyContext) {
  const started = Date.now();
  try {
    const version = await ctx.client.version();
    return healthReport({
      checks: [
        reachabilityCheck(true, Date.now() - started),
        {
          id: "api",
          label: "API accepts the token",
          ok: true,
          detail: `Coolify ${version}`,
        },
      ],
      weights: { reachability: 1, api: 0 },
      latencyMs: Date.now() - started,
    });
  } catch (error) {
    return healthReport({
      checks: [
        {
          ...reachabilityCheck(false),
          detail:
            error instanceof Error ? error.message : "Coolify unreachable",
        },
      ],
      weights: { reachability: 1 },
      latencyMs: Date.now() - started,
    });
  }
}
