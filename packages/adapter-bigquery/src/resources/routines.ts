import { defineResource, z } from "@northgraindata/dsui-adapter-sdk";
import type { BigQueryContext } from "../context.js";
import { isoTime } from "../values.js";

export const routineDetails = defineResource({
  id: "routine-details",
  input: z.object({
    dataset: z.string().min(1),
    table: z.string().min(1),
    model: z.boolean(),
  }),
  query: async ({ dataset, table, model }, ctx: BigQueryContext) => {
    if (model) {
      const found = (await ctx.client.models(dataset)).find(
        (entry) => entry.modelReference.modelId === table,
      );
      return [
        {
          details: {
            type: found?.modelType ?? "-",
            lastAltered: isoTime(found?.lastModifiedTime) ?? "-",
          },
          definitions: [],
        },
      ];
    }
    const found = (await ctx.client.routines(dataset)).find(
      (entry) => entry.routineReference.routineId === table,
    );
    return [
      {
        details: {
          type: found?.routineType?.replaceAll("_", " ") ?? "-",
          language: found?.language ?? "-",
          lastAltered: isoTime(found?.lastModifiedTime) ?? "-",
        },
        definitions: found?.definitionBody
          ? [{ text: found.definitionBody }]
          : [],
      },
    ];
  },
});
