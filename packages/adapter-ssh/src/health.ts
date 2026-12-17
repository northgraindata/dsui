import {
  type AdapterHealthCheck,
  type AdapterHealthReport,
  healthReport,
} from "@northgraindata/dsui-adapter-sdk";
import type { SshContext } from "./context.js";
import { readResources } from "./probes.js";
import { hostKeyStatus } from "./resources.js";

const FULL_PERCENT = 90;
const LOW_MEMORY_RATIO = 0.05;

function failed(check: AdapterHealthCheck): AdapterHealthReport {
  return { status: "unavailable", score: 0, checks: [check] };
}

export async function sshHealth(ctx: SshContext): Promise<AdapterHealthReport> {
  try {
    const key = await hostKeyStatus(ctx);
    if (key.state !== "confirmed")
      return failed({
        id: "host-key",
        label: "Host key confirmed",
        ok: false,
        detail:
          key.state === "unconfirmed"
            ? `Confirm the fingerprint ${key.observed}`
            : `The host key changed to ${key.observed}. Expected ${key.expected}`,
      });
    const usage = await readResources(ctx.connection);
    const full = usage.disks.filter(
      (disk) =>
        disk.usedPercent >= FULL_PERCENT ||
        (disk.inodesUsedPercent ?? 0) >= FULL_PERCENT,
    );
    const { availableBytes, totalBytes } = usage.memory;
    return healthReport({
      checks: [
        { id: "host-key", label: "Host key confirmed", ok: true },
        { id: "reachability", label: "Server reachable", ok: true },
        {
          id: "disk",
          label: "Disk space and inodes",
          ok: full.length === 0,
          ...(full.length
            ? {
                detail: full
                  .map(
                    (disk) =>
                      `${disk.mount}: ${disk.usedPercent}% space, ${disk.inodesUsedPercent ?? "?"}% inodes`,
                  )
                  .join("; "),
              }
            : {}),
        },
        {
          id: "memory",
          label: "Available memory",
          ok: !(
            availableBytes !== null &&
            totalBytes &&
            availableBytes / totalBytes < LOW_MEMORY_RATIO
          ),
        },
      ],
      weights: { disk: 0.3, memory: 0.2 },
    });
  } catch (error) {
    return failed({
      id: "reachability",
      label: "Server reachable",
      ok: false,
      detail: error instanceof Error ? error.message : "Health probe failed",
    });
  }
}
