import type { SshConnection } from "./client.js";
import { redact } from "./redact.js";
import { pairs, remoteFailure, sections } from "./shell.js";

/**
 * Inventory is read only: no writes, no sudo, and no environment variables,
 * container configuration, command lines or secret files.
 */
const PROBE_TIMEOUT_MS = 30_000;
const MAX_LOG_BYTES = 64 * 1024;

export type ProbeStatus =
  | "ok"
  | "not-installed"
  | "permission-denied"
  | "unavailable";

export interface SystemInfo {
  hostname: string;
  os: string;
  kernel: string;
  arch: string;
  uptimeSeconds: number | null;
  account: {
    user: string;
    uid: number;
    groups: string[];
    privilege: "root" | "root-equivalent" | "sudo-group" | "limited";
    explanation: string;
  };
}

export interface Disk {
  mount: string;
  filesystem: string;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  usedPercent: number;
  inodesTotal: number | null;
  inodesUsed: number | null;
  inodesUsedPercent: number | null;
}

export interface ResourceUsage {
  cpu: {
    cores: number | null;
    load1: number | null;
    load5: number | null;
    load15: number | null;
  };
  memory: {
    totalBytes: number | null;
    availableBytes: number | null;
    swapTotalBytes: number | null;
    swapFreeBytes: number | null;
  };
  disks: Disk[];
}

export interface Container {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  ports: string;
}

export interface Service {
  name: string;
  active: string;
  sub: string;
  description: string;
}

export interface LogResult {
  status: ProbeStatus;
  detail?: string;
  text: string;
  truncated: boolean;
}

async function probe(
  connection: SshConnection,
  script: string,
): Promise<string> {
  const result = await connection.run(script, { timeoutMs: PROBE_TIMEOUT_MS });
  if (result.code !== 0) throw remoteFailure(result.code, result.stderr);
  return result.stdout;
}

const finite = (value: string | undefined): number | null => {
  const parsed = value === undefined || value === "" ? NaN : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const SYSTEM_SCRIPT = `
echo @@system
echo "hostname=$(hostname 2>/dev/null || cat /etc/hostname 2>/dev/null)"
echo "os=$(sed -n 's/^PRETTY_NAME=//p' /etc/os-release 2>/dev/null | tr -d '"')"
echo "kernel=$(uname -sr)"
echo "arch=$(uname -m)"
echo "uptime=$(cut -d' ' -f1 /proc/uptime 2>/dev/null)"
echo "user=$(id -un)"
echo "uid=$(id -u)"
echo "groups=$(id -Gn)"
`;

export function privilegeOf(
  uid: number,
  groups: readonly string[],
): Pick<SystemInfo["account"], "privilege" | "explanation"> {
  if (uid === 0)
    return {
      privilege: "root",
      explanation:
        "This account is root and can change anything on the server.",
    };
  if (groups.includes("docker"))
    return {
      privilege: "root-equivalent",
      explanation:
        "This account can use Docker, which gives full control of the whole server.",
    };
  if (groups.some((group) => ["sudo", "wheel", "admin"].includes(group)))
    return {
      privilege: "sudo-group",
      explanation:
        "This account is in an administrator group and may be able to run commands as root.",
    };
  return {
    privilege: "limited",
    explanation:
      "This account is not in a known administrator group. It can run any command its own file permissions allow.",
  };
}

export function parseSystem(output: string): SystemInfo {
  const values = pairs(sections(output).get("system"));
  const uid = finite(values.uid) ?? -1;
  const groups = (values.groups ?? "").split(" ").filter(Boolean);
  const uptime = finite(values.uptime);
  return {
    hostname: values.hostname ?? "",
    os: values.os || values.kernel || "",
    kernel: values.kernel ?? "",
    arch: values.arch ?? "",
    uptimeSeconds: uptime === null ? null : Math.floor(uptime),
    account: {
      user: values.user ?? "",
      uid,
      groups,
      ...privilegeOf(uid, groups),
    },
  };
}

export const RESOURCES_SCRIPT = `
echo @@cpu
echo "cores=$(nproc 2>/dev/null || grep -c '^processor' /proc/cpuinfo 2>/dev/null)"
echo "load=$(cat /proc/loadavg 2>/dev/null)"
echo @@memory
cat /proc/meminfo 2>/dev/null
echo @@disk
df -P -k 2>/dev/null
echo @@inodes
df -P -i 2>/dev/null
true
`;

const VIRTUAL_MOUNT = /^\/(dev|proc|sys|run)(\/|$)/;
const DF_LINE = /^(.+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+%|-)\s+(\/.*)$/;

function dfRows(lines: readonly string[] = []) {
  return lines.flatMap((line) => {
    const match = DF_LINE.exec(line);
    if (!match) return [];
    const [, filesystem, total, used, available, percent, mount] =
      match as unknown as string[];
    return [
      {
        filesystem: filesystem as string,
        total: Number(total),
        used: Number(used),
        available: Number(available),
        percent: Number.parseInt(percent as string, 10) || 0,
        mount: mount as string,
      },
    ];
  });
}

export function parseResources(output: string): ResourceUsage {
  const parts = sections(output);
  const cpu = pairs(parts.get("cpu"));
  const load = (cpu.load ?? "").split(" ");
  const memory = Object.fromEntries(
    (parts.get("memory") ?? []).flatMap((line) => {
      const match = /^(\w+):\s+(\d+)/.exec(line);
      return match ? [[match[1], Number(match[2]) * 1024]] : [];
    }),
  ) as Record<string, number | undefined>;
  const inodes = new Map(
    dfRows(parts.get("inodes")).map((row) => [row.mount, row]),
  );
  return {
    cpu: {
      cores: finite(cpu.cores),
      load1: finite(load[0]),
      load5: finite(load[1]),
      load15: finite(load[2]),
    },
    memory: {
      totalBytes: memory.MemTotal ?? null,
      availableBytes: memory.MemAvailable ?? null,
      swapTotalBytes: memory.SwapTotal ?? null,
      swapFreeBytes: memory.SwapFree ?? null,
    },
    disks: dfRows(parts.get("disk"))
      .filter((row) => row.total > 0 && !VIRTUAL_MOUNT.test(row.mount))
      .map((row) => {
        const inode = inodes.get(row.mount);
        return {
          mount: row.mount,
          filesystem: row.filesystem,
          totalBytes: row.total * 1024,
          usedBytes: row.used * 1024,
          availableBytes: row.available * 1024,
          usedPercent: row.percent,
          inodesTotal: inode?.total ?? null,
          inodesUsed: inode?.used ?? null,
          inodesUsedPercent: inode?.percent ?? null,
        };
      }),
  };
}

export const CONTAINERS_SCRIPT = `
echo @@status
command -v docker >/dev/null 2>&1 || { echo not-installed; return 0; }
if out=$(docker ps -a --no-trunc --format '{{.ID}}{{"\\t"}}{{.Names}}{{"\\t"}}{{.Image}}{{"\\t"}}{{.State}}{{"\\t"}}{{.Status}}{{"\\t"}}{{.Ports}}' 2>&1); then
  echo ok
  echo @@rows
else
  echo failed
  echo @@error
fi
printf '%s\\n' "$out"
`;

function failureStatus(text: string): ProbeStatus {
  return /permission denied/i.test(text) ? "permission-denied" : "unavailable";
}

export function parseContainers(output: string): {
  status: ProbeStatus;
  detail?: string;
  containers: Container[];
} {
  const parts = sections(output);
  const state = parts.get("status")?.[0];
  if (state === "not-installed")
    return { status: "not-installed", containers: [] };
  if (state !== "ok") {
    const detail = redact((parts.get("error") ?? []).join("\n")).slice(0, 500);
    return { status: failureStatus(detail), detail, containers: [] };
  }
  return {
    status: "ok",
    containers: (parts.get("rows") ?? []).flatMap((line) => {
      const fields = line.split("\t");
      if (fields.length !== 6) return [];
      const [id, name, image, status, detail, ports] = fields as [
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      return [{ id, name, image, state: status, status: detail, ports }];
    }),
  };
}

export const SERVICES_SCRIPT = `
echo @@status
command -v systemctl >/dev/null 2>&1 || { echo not-installed; return 0; }
if out=$(systemctl list-units --type=service --all --no-legend --plain --no-pager 2>&1); then
  echo ok
  echo @@rows
else
  echo failed
  echo @@error
fi
printf '%s\\n' "$out"
`;

export function parseServices(output: string): {
  status: ProbeStatus;
  detail?: string;
  services: Service[];
} {
  const parts = sections(output);
  const state = parts.get("status")?.[0];
  if (state === "not-installed")
    return { status: "not-installed", services: [] };
  if (state !== "ok") {
    const detail = redact((parts.get("error") ?? []).join("\n")).slice(0, 500);
    return { status: failureStatus(detail), detail, services: [] };
  }
  return {
    status: "ok",
    services: (parts.get("rows") ?? []).slice(0, 500).flatMap((line) => {
      const match = /^\s*(\S+)\s+\S+\s+(\S+)\s+(\S+)\s*(.*)$/.exec(line);
      if (!match) return [];
      const [, name, active, sub, description] = match as unknown as string[];
      return [
        {
          name: name as string,
          active: active as string,
          sub: sub as string,
          description: redact(description ?? ""),
        },
      ];
    }),
  };
}

/** No spaces, quotes or leading dash: the name is safe inside single quotes. */
export const LOG_NAME = /^[A-Za-z0-9][A-Za-z0-9_.@:-]{0,127}$/;

export function logScript(input: {
  source: "journal" | "service" | "container";
  name?: string;
  lines: number;
}): string {
  if (input.name !== undefined && !LOG_NAME.test(input.name))
    throw new Error("Invalid log source name");
  if (input.source !== "journal" && !input.name)
    throw new Error(`A name is required for ${input.source} logs`);
  const lines = Math.trunc(input.lines);
  const tool = input.source === "container" ? "docker" : "journalctl";
  const command =
    input.source === "container"
      ? `docker logs --tail ${lines} '${input.name}'`
      : `journalctl -n ${lines} --no-pager -o short-iso${
          input.source === "service" ? ` -u '${input.name}'` : ""
        }`;
  return `
command -v ${tool} >/dev/null 2>&1 || { echo @@rc=127; return 0; }
{ ${command} 2>&1; echo "@@rc=$?"; } | tail -c ${MAX_LOG_BYTES}
`;
}

export function parseLog(output: string): LogResult {
  const match = /@@rc=(\d+)\n?$/.exec(output);
  const code = Number(match?.[1] ?? 1);
  const body = output.slice(0, match?.index ?? output.length);
  const truncated = Buffer.byteLength(output) >= MAX_LOG_BYTES;
  if (code === 127 && body === "")
    return { status: "not-installed", text: "", truncated: false };
  const text = redact(body);
  if (code !== 0)
    return {
      status: failureStatus(text),
      detail: text.slice(-500),
      text: "",
      truncated,
    };
  // journalctl succeeds but hides other users' entries from limited accounts.
  const hidden =
    /not seeing messages from other users|insufficient permissions/i;
  return hidden.test(text)
    ? {
        status: "permission-denied",
        detail: "This account cannot read the system journal.",
        text,
        truncated,
      }
    : { status: "ok", text, truncated };
}

export const readSystem = async (connection: SshConnection) =>
  parseSystem(await probe(connection, SYSTEM_SCRIPT));
export const readResources = async (connection: SshConnection) =>
  parseResources(await probe(connection, RESOURCES_SCRIPT));
export const readContainers = async (connection: SshConnection) =>
  parseContainers(await probe(connection, CONTAINERS_SCRIPT));
export const readServices = async (connection: SshConnection) =>
  parseServices(await probe(connection, SERVICES_SCRIPT));
export const readLog = async (
  connection: SshConnection,
  input: Parameters<typeof logScript>[0],
) => parseLog(await probe(connection, logScript(input)));
