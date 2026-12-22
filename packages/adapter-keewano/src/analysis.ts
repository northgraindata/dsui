import { defineResource, z } from "@northgraindata/dsui-adapter-sdk";
import type { KeewanoContext } from "./context.js";
import type { KeewanoTool } from "./mcp.js";

/** Resource id to the Keewano tool behind it. */
const TOOLS = {
  "behavior-digest": "get_behavior_digest",
  "engagement-report": "get_engagement_report",
  "economy-report": "get_economy_report",
  "progression-report": "get_progression_report",
  "data-table": "get_data_table",
  "sql-query": "run_sql_query",
  "lua-query": "run_script_query",
} satisfies Record<string, KeewanoTool>;

export const queryGuide = defineResource({
  id: "query-guide",
  description:
    "Read before using behavior-digest, data-table, a report, sql-query or lua-query. Without sections: what the query is for, its arguments and the guide's table of contents. With sections: those parts of Keewano's reference.",
  input: z.object({
    query: z.enum([
      "behavior-digest",
      "engagement-report",
      "economy-report",
      "progression-report",
      "data-table",
      "sql-query",
      "lua-query",
    ]),
    sections: z
      .array(z.string())
      .default([])
      .describe(
        "Section ids from the table of contents. Ask for one or two at a time: a longer answer is cut off.",
      ),
  }),
  query: async ({ query, sections }, ctx: KeewanoContext) => {
    const tool = TOOLS[query];
    // The digest describes itself; Keewano has no separate guide for it.
    const guided = tool !== "get_behavior_digest";
    const read = () =>
      ctx.client.tool("get_tool_guide", {
        tool,
        ...(sections.length ? { sections } : {}),
      });
    if (sections.length && guided) return { guide: await read() };
    // SQL and Lua take their text through this adapter, not Keewano's arguments.
    if (query === "sql-query" || query === "lua-query")
      return { guide: await read() };
    return {
      ...(await ctx.client.toolInfo(tool)),
      ...(guided ? { contents: await read() } : {}),
    };
  },
});

const toolInput = z.object({
  arguments: z
    .record(z.string(), z.unknown())
    .describe(
      "Keewano's arguments for this query, as query-guide lists them. The project is set by the connection.",
    ),
});

function analysis(id: keyof typeof TOOLS, description: string) {
  return defineResource({
    id,
    description: `${description} Read query-guide with query "${id}" first.`,
    input: toolInput,
    query: async ({ arguments: input }, ctx: KeewanoContext) => ({
      result: await ctx.client.tool(TOOLS[id], input),
    }),
  });
}

export const behaviorDigest = analysis(
  "behavior-digest",
  "Start here to explain WHY a metric moved: compares what two or more groups did (before and after a date, churned and retained, payers and not), with errors and example journeys. Keep topK small, and confirm a surprising finding with sql-query.",
);
export const engagementReport = analysis(
  "engagement-report",
  "How often and how long users are active, by the day they registered.",
);
export const economyReport = analysis(
  "economy-report",
  "Where virtual currencies and items are earned and spent.",
);
export const progressionReport = analysis(
  "progression-report",
  "How far users get through worlds and levels, and where they stop.",
);
export const dataTable = analysis(
  "data-table",
  "Metrics broken down by up to five dimensions, with cohorts side by side: counts, funnels, retention, revenue.",
);
