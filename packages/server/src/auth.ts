import type { MiddlewareHandler } from "hono";

/**
 * Authorization primitives for OSS DSUI.
 *
 * OSS has no identity provider. It is a developer tool: a single operator runs
 * it locally against their own pipelines, and an installation that needs
 * authentication puts DSUI behind a reverse proxy that handles it. This module
 * therefore owns only the *authorization vocabulary* — the roles and the
 * permission each role implies — and never the question of who is calling.
 *
 * Identity is a plugin concern. A plugin registers an authentication provider
 * and DSUI asks it for a `PluginPrincipal`; a first-party RBAC plugin narrows
 * what that principal may do.
 */

export type Role = "owner" | "admin" | "operator" | "viewer";
export type Permission = "inspect" | "execute" | "manage";

/**
 * The principal OSS assumes when no authentication plugin is installed.
 *
 * It is a fixed local identity with full permissions, matching the previous
 * unauthenticated mode. Requests are not attributable to a person, which is
 * why this is only correct for the single-operator deployment OSS targets.
 */
export const LOCAL_PRINCIPAL_ID = "local";

export type Principal = {
  id: string;
  role: Role;
  /** Plugin-defined context; never interpreted by the host. */
  attributes?: Readonly<Record<string, unknown>>;
};

/**
 * Permission grants per role.
 *
 * `viewer` is read-only, `operator` adds execution, and `admin`/`owner` add
 * configuration changes. A plugin's `authorize` may narrow these grants but
 * never widen them, so this table is a hard ceiling for every install.
 */
const grants: Record<Role, readonly Permission[]> = {
  owner: ["inspect", "execute", "manage"],
  admin: ["inspect", "execute", "manage"],
  operator: ["inspect", "execute"],
  viewer: ["inspect"],
};

export function allowed(principal: Principal, permission: Permission): boolean {
  return grants[principal.role]?.includes(permission) ?? false;
}

declare module "hono" {
  interface ContextVariableMap {
    principal: Principal;
  }
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Host names from a comma separated list such as `DSUI_ALLOWED_HOSTS`. */
export function parseAllowedHosts(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

const hostName = (host: string) => host.toLowerCase().replace(/:\d+$/, "");

/**
 * Refuses requests that a web page, rather than the operator, is making.
 *
 * Without an authentication plugin every caller is the local owner, so
 * whichever page the operator has open in the same browser could otherwise
 * drive the API. Two checks apply, and only in this credential-free mode:
 * - A request that is not a read must come from the same origin. Browsers say
 *   so in `Sec-Fetch-Site`; when that is missing, an `Origin` that differs from
 *   `Host` is refused. Callers that send neither header (CLI, CI) pass.
 * - When `allowedHosts` is set, the `Host` header must be loopback or listed,
 *   which stops DNS rebinding. It is opt-in because the right names depend on
 *   how DSUI is reached.
 */
export function localOwnerGuard(
  allowedHosts: readonly string[] = [],
): MiddlewareHandler {
  return async (context, next) => {
    const host = context.req.header("host") ?? "";
    if (
      allowedHosts.length > 0 &&
      !LOOPBACK_HOSTS.has(hostName(host)) &&
      !allowedHosts.includes(hostName(host))
    )
      return context.json({ message: "Host not allowed" }, 421);
    if (["GET", "HEAD", "OPTIONS"].includes(context.req.method)) return next();
    const site = context.req.header("sec-fetch-site");
    if (site !== undefined) {
      if (site !== "same-origin" && site !== "none")
        return context.json({ message: "Cross-site request refused" }, 403);
      return next();
    }
    const origin = context.req.header("origin");
    if (origin !== undefined) {
      let originHost = "";
      try {
        originHost = new URL(origin).host.toLowerCase();
      } catch {
        // "null" and malformed values are refused below.
      }
      if (originHost === "" || originHost !== host.toLowerCase())
        return context.json({ message: "Cross-site request refused" }, 403);
    }
    return next();
  };
}

/**
 * Assigns the local principal to every request.
 *
 * With no authentication plugin installed there is nothing to verify, so the
 * request proceeds as the local operator. When an authentication plugin is
 * active the plugin runtime resolves the real principal instead; this
 * middleware is not installed in that case.
 */
export function localPrincipalMiddleware(): MiddlewareHandler {
  return async (context, next) => {
    context.set("principal", {
      id: LOCAL_PRINCIPAL_ID,
      role: "owner",
    });
    return next();
  };
}
