import { defineAdapter, z } from "@northgraindata/dsui-adapter-sdk";

type Mode = "ok" | "unconfigured" | "invalid";

/** One warehouse that used some credits, with workloads but no findings. */
export default defineAdapter<{ mode: Mode }, { method: "memory"; mode: Mode }>({
  metadata: { id: "costs-fixture", name: "Costs fixture", version: "1.0.0" },
  health: async () => ({ status: "healthy", score: 100, checks: [] }),
  connectionMethods: {
    memory: {
      label: "In memory",
      schema: z.object({
        mode: z.enum(["ok", "unconfigured", "invalid"]).default("ok"),
      }),
    },
  },
  context: (config) => ({ mode: config.mode }),
  costs: {
    usage: (range, ctx) => {
      if (ctx.mode === "unconfigured")
        return {
          status: "not-configured",
          missing: ["Billing key"],
          hint: "Add the key to the connection.",
        };
      return {
        status: "ok",
        units: [{ id: "credit", label: "credits", listPrice: 2 }],
        records: [
          {
            day: range.from,
            resource: "etl",
            category: "compute",
            unit: "credit",
            // A negative quantity must never reach a plugin.
            quantity: ctx.mode === "invalid" ? -1 : 5,
          },
        ],
      };
    },
    workloads: ({ limit }) =>
      [{ id: "q1", name: "SELECT 1", resource: "etl", share: 0.5 }].slice(
        0,
        limit,
      ),
  },
});
