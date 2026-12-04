import {
  defineResource,
  type PluginContext,
  poll,
} from "@northgraindata/dsui-plugin-sdk";
import {
  sampleCpu,
  sampleDisk,
  sampleMemory,
  sampleProcessMemory,
  sampleUptime,
} from "../context.js";
import type { Snapshot } from "../contract.js";
import { recentOperations } from "../stores/history.js";
import { formatDuration } from "./host.js";

type MonitoringContext = PluginContext<{
  paths: { path: string; mount: string }[];
  maxVolumes: number;
}>;

/** Adapter processes and what they ran name services, so only administrators see them. */
async function work(context: MonitoringContext) {
  try {
    await context.access.requireAdmin?.();
  } catch {
    return { processes: [], activity: [] };
  }
  const diagnostics = await context.diagnostics?.read();
  const names = new Map<string, string>();
  const nameOf = async (serviceId: string | null) => {
    if (!serviceId) return "Unassigned";
    const known = names.get(serviceId);
    if (known) return known;
    const name = (await context.services.get(serviceId))?.name ?? serviceId;
    names.set(serviceId, name);
    return name;
  };
  const processes: Snapshot["processes"] = [];
  for (const entry of diagnostics?.processes ?? [])
    processes.push({
      pid: entry.pid,
      service: await nameOf(entry.serviceId),
      adapter: entry.adapterId,
      cpu: entry.cpuPercent,
      memory: entry.rssBytes,
    });
  const running = new Set(
    diagnostics?.operations
      .filter((entry) => entry.outcome === "active")
      .map((entry) => entry.id),
  );
  const activity: Snapshot["activity"] = [];
  for (const operation of recentOperations(context.storage))
    activity.push({
      id: operation.id,
      at: operation.startedAt,
      service: await nameOf(operation.serviceId),
      adapter: operation.adapterId,
      kind: operation.kind,
      took: operation.durationMs,
      // An operation still "active" that nothing observes any more was cut off.
      outcome:
        operation.outcome === "active" && !running.has(operation.id)
          ? "interrupted"
          : operation.outcome,
    });
  processes.sort((a, b) => (b.memory ?? 0) - (a.memory ?? 0));
  return { processes, activity };
}

/** Everything the page shows apart from the history series. */
export const hostSnapshot = defineResource({
  id: "host-snapshot",
  query: async (
    _input: unknown,
    context: MonitoringContext,
  ): Promise<Snapshot> => {
    const cpu = sampleCpu();
    const memory = sampleMemory();
    const volumes: Snapshot["volumes"] = [];
    for (const { path, mount } of context.config.paths.slice(
      0,
      context.config.maxVolumes,
    )) {
      const sample = await sampleDisk(path, mount);
      if (sample)
        volumes.push({
          mount,
          path,
          used: sample.totalBytes - sample.freeBytes,
          total: sample.totalBytes,
        });
    }
    return {
      cores: cpu.cores,
      load: [...cpu.loadAverage],
      memoryUsed: memory.usedBytes,
      memoryTotal: memory.totalBytes,
      processMemory: sampleProcessMemory(),
      processUptime: formatDuration(process.uptime()),
      hostUptime: formatDuration(sampleUptime()),
      volumes,
      ...(await work(context)),
    };
  },
  refresh: poll("5s"),
});
