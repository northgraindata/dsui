/* The counts beside the sidebar's pages: what needs someone's attention. */
import { defineResource, poll } from "@northgraindata/dsui-adapter-sdk";
import type { AirflowContext } from "../context.js";

export const failingDagCount = defineResource({
  id: "failing-dag-count",
  query: async (_, { client }: AirflowContext): Promise<number> => {
    // Airflow 2 cannot filter its DAG list by the latest run, so no count.
    if (!client.dagFilters.includes("latest")) return 0;
    const { total } = await client.listDagPage({
      limit: 1,
      offset: 0,
      search: "",
      paused: false,
      latest: "failed",
    });
    return total;
  },
  refresh: poll("30s"),
});

export const fullPoolCount = defineResource({
  id: "full-pool-count",
  query: async (_, { client }: AirflowContext): Promise<number> => {
    let full = 0;
    let read = 0;
    let total = 1;
    while (read < total) {
      const page = await client.listPoolPage({
        limit: 100,
        offset: read,
        search: "",
      });
      if (!page.items.length) break;
      full += page.items.filter(
        (pool) => pool.slots > 0 && pool.occupiedSlots >= pool.slots,
      ).length;
      read += page.items.length;
      total = page.total;
    }
    return full;
  },
  refresh: poll("30s"),
});
