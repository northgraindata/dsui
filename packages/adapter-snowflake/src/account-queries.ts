export interface ComputePool {
  name: string;
  family: string;
  state: "ACTIVE" | "SUSPENDED" | "RESIZING";
  activeNodes: number;
  idleNodes: number;
  minNodes: number;
  maxNodes: number;
  autoSuspend: number;
}

export interface ResourceMonitor {
  name: string;
  quota: number;
  used: number;
  frequency: string;
  warehouses: string[];
  notifyAt: number[];
  suspendAt: number | null;
  suspendImmediateAt: number | null;
}

export interface SnowflakeUser {
  name: string;
  kind: "Person" | "Service";
  role: string;
  mfa: boolean;
  lastLogin: string | null;
  disabled: boolean;
}

export interface SnowflakeRole {
  name: string;
  comment: string | null;
  grants: string[];
  assignedToUsers: number;
}

export interface AccountParameter {
  key: string;
  value: string;
  defaultValue: string;
  level: string;
  description: string;
}

export interface AccountQueries {
  listComputePools(): Promise<ComputePool[]>;
  alterComputePool(name: string, action: "suspend" | "resume"): Promise<void>;
  listResourceMonitors(): Promise<ResourceMonitor[]>;
  listUsers(): Promise<SnowflakeUser[]>;
  listRoles(): Promise<SnowflakeRole[]>;
  listParameters(): Promise<AccountParameter[]>;
}

type Binds = readonly (string | number | boolean | null)[];
type Run = (
  sql: string,
  maxRows: number,
  binds?: Binds,
) => Promise<Record<string, unknown>[]>;

function quoteIdent(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function str(value: unknown): string {
  return value == null ? "" : String(value);
}

function optStr(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}

function parsePercents(value: unknown): number[] {
  if (!value) return [];
  return String(value)
    .split(",")
    .map((part) => Number(part.replaceAll("%", "").trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

async function tryRows(
  run: Run,
  sql: string,
  maxRows: number,
): Promise<Record<string, unknown>[]> {
  try {
    return await run(sql, maxRows);
  } catch {
    return [];
  }
}

export function createAccountQueries(
  run: Run,
  execute: (sql: string, maxRows: number) => Promise<unknown>,
): AccountQueries {
  return {
    async listComputePools() {
      const rows = await tryRows(run, "SHOW COMPUTE POOLS", 200);
      return rows.map((row) => {
        const rawState = str(row.state).toUpperCase();
        const state: ComputePool["state"] =
          rawState === "SUSPENDED"
            ? "SUSPENDED"
            : rawState === "RESIZING"
              ? "RESIZING"
              : "ACTIVE";
        return {
          name: str(row.name),
          family: str(row.instance_family),
          state,
          activeNodes: Number(row.num_services ?? row.active_nodes ?? 0),
          idleNodes: Number(row.idle_nodes ?? 0),
          minNodes: Number(row.min_nodes ?? 1),
          maxNodes: Number(row.max_nodes ?? 1),
          autoSuspend: Number(row.auto_suspend_secs ?? 0),
        };
      });
    },

    async alterComputePool(name, action) {
      const verb = action === "resume" ? "RESUME" : "SUSPEND";
      await execute(`ALTER COMPUTE POOL ${quoteIdent(name)} ${verb}`, 1);
    },

    async listResourceMonitors() {
      const rows = await tryRows(run, "SHOW RESOURCE MONITORS", 200);
      return rows.map((row) => ({
        name: str(row.name),
        quota: Number(row.credit_quota ?? 0),
        used: Number(row.used_credits ?? 0),
        frequency: str(row.frequency) || "MONTHLY",
        warehouses:
          str(row.level).toUpperCase() === "ACCOUNT"
            ? ["Account"]
            : str(row.warehouses)
                .split(",")
                .map((w) => w.trim())
                .filter(Boolean),
        notifyAt: parsePercents(row.notify_at),
        suspendAt: parsePercents(row.suspend_at)[0] ?? null,
        suspendImmediateAt:
          parsePercents(row.suspend_immediately_at)[0] ?? null,
      }));
    },

    async listUsers() {
      const rows = await tryRows(run, "SHOW USERS", 1_000);
      return rows.map((row) => {
        const type = str(row.type).toUpperCase();
        return {
          name: str(row.name),
          kind:
            type === "SERVICE" || type === "LEGACY_SERVICE"
              ? "Service"
              : "Person",
          role: str(row.default_role) || "PUBLIC",
          mfa:
            row.ext_authn_duo === true ||
            str(row.ext_authn_duo) === "true" ||
            Boolean(row.has_mfa),
          lastLogin: optStr(row.last_success_login),
          disabled: row.disabled === true || str(row.disabled) === "true",
        };
      });
    },

    async listRoles() {
      const rows = await tryRows(run, "SHOW ROLES", 500);
      return rows.map((row) => ({
        name: str(row.name),
        comment: optStr(row.comment),
        grants: [],
        assignedToUsers: Number(row.assigned_to_users ?? 0),
      }));
    },

    async listParameters() {
      const rows = await tryRows(run, "SHOW PARAMETERS IN ACCOUNT", 500);
      return rows.map((row) => ({
        key: str(row.key),
        value: str(row.value),
        defaultValue: str(row.default),
        level: str(row.level),
        description: str(row.description),
      }));
    },
  };
}
