import type {
  AdapterNavigation,
  PageDocument,
  RefreshStrategy,
} from "@northgraindata/dsui-adapter-sdk";
import type {
  HealthStatus,
  PublicAdapter,
  PublicService,
} from "@northgraindata/dsui-core";
import type {
  PluginCatalog,
  PluginSlotResult,
} from "@northgraindata/dsui-plugin-sdk";
import { SERVICE_CONNECTIONS_CHANGED } from "./service-events";
import { fieldLabel } from "./service-pages";

/** Canonical server contracts. New code uses these; see legacy aliases below. */
export type { HealthStatus, PageDocument, PublicAdapter, PublicService };
export type Health = HealthStatus["status"];

export type Service = {
  id: string;
  name: string;
  adapter: string;
  category: string;
  endpoint?: string;
  health: Health;
  detail?: string;
  latencyMs?: number;
  managedBy?: "configuration" | "ui";
  capabilities?: string[];
  mocked?: boolean;
  logo?: string;
};
export type Adapter = {
  id: string;
  version?: string;
  author?: string;
  presentation?: PublicAdapter["presentation"];
  status?: PublicAdapter["status"];
  detail?: string;
  name: string;
  category: string;
  description: string;
  logo?: string;
  fields: Field[];
  connectionMethods?: ConnectionMethod[];
};

export type Field = {
  key: string;
  label: string;
  type?: "text" | "password" | "number" | "boolean" | "list" | "select";
  placeholder?: string;
  required?: boolean;
  options?: Array<{ label: string; value: string }>;
};

/** A secret manager a plugin offers for pointing a field at a stored secret. */
export type SecretProvider = {
  id: string;
  label: string;
  description?: string;
  reference: { label: string; placeholder?: string; hint?: string };
  /** Whether the manager can suggest secrets while a person types. */
  searchable: boolean;
};

export type SecretSuggestions =
  | {
      available: true;
      items: Array<{ reference: string; label?: string; description?: string }>;
    }
  /** The manager cannot list secrets for this installation: use a plain input. */
  | { available: false; items: [] };

/** What a field holds when it points at a secret instead of containing one. */
export type SecretReference = { provider: string; reference: string };

export type ConnectionMethod = {
  id: string;
  label: string;
  description?: string;
  fields: Field[];
  group?: {
    id: string;
    label: string;
    description?: string;
  };
};

type JsonSchema = Record<string, unknown>;

function schemaFields(schema: JsonSchema | undefined): Field[] {
  if (!schema) return [];
  const properties = schema.properties;
  if (
    !properties ||
    typeof properties !== "object" ||
    Array.isArray(properties)
  )
    return [];
  const required = new Set(
    Array.isArray(schema.required)
      ? schema.required.filter((key): key is string => typeof key === "string")
      : [],
  );
  return Object.entries(properties).flatMap(([key, value]) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const field = value as JsonSchema;
    const type = Array.isArray(field.type)
      ? field.type.find((entry) => entry !== "null")
      : field.type;
    const enumValues = Array.isArray(field.enum)
      ? field.enum.filter((entry): entry is string => typeof entry === "string")
      : [];
    return [
      {
        key,
        label: fieldLabel(key),
        type: enumValues.length
          ? "select"
          : type === "boolean"
            ? "boolean"
            : type === "number" || type === "integer"
              ? "number"
              : /token|password|secret|key/i.test(key) && !/path$/i.test(key)
                ? "password"
                : "text",
        ...(enumValues.length
          ? {
              options: enumValues.map((option) => ({
                label: option,
                value: option,
              })),
            }
          : {}),
        required: required.has(key),
      },
    ];
  });
}

export type ConnectionTopEntry =
  | { kind: "method"; method: ConnectionMethod }
  | {
      kind: "group";
      id: string;
      label: string;
      description?: string;
      methods: ConnectionMethod[];
    };

/**
 * Groups connection methods into top-level tabs: ungrouped methods stand
 * alone, grouped methods collect under their group in first-seen order.
 */
export function connectionTopEntries(
  methods?: ConnectionMethod[],
): ConnectionTopEntry[] {
  const entries: ConnectionTopEntry[] = [];
  const groups = new Map<
    string,
    Extract<ConnectionTopEntry, { kind: "group" }>
  >();
  for (const method of methods ?? []) {
    if (!method.group) {
      entries.push({ kind: "method", method });
      continue;
    }
    let entry = groups.get(method.group.id);
    if (!entry) {
      entry = {
        kind: "group",
        id: method.group.id,
        label: method.group.label,
        ...(method.group.description
          ? { description: method.group.description }
          : {}),
        methods: [],
      };
      groups.set(method.group.id, entry);
      entries.push(entry);
    }
    entry.methods.push(method);
  }
  return entries;
}

export function firstLeaf(
  top?: ConnectionTopEntry,
): ConnectionMethod | undefined {
  if (!top) return undefined;
  return top.kind === "group" ? top.methods[0] : top.method;
}

export function adapterFromPublicAdapter(adapter: PublicAdapter): Adapter {
  const fields = schemaFields(adapter.connectionSchema);
  const connectionMethods = adapter.connectionMethods?.map((method) => ({
    id: method.id,
    label: method.label,
    ...(method.description ? { description: method.description } : {}),
    fields: schemaFields(method.schema),
    ...(method.group ? { group: { ...method.group } } : {}),
  }));
  return {
    id: adapter.id,
    name: adapter.name,
    category: adapter.presentation?.category ?? "Other",
    version: adapter.version,
    author: adapter.author,
    presentation: adapter.presentation,
    status: adapter.status,
    detail: adapter.detail,
    description: adapter.description,
    ...(adapter.iconUrl ? { logo: adapter.iconUrl } : {}),
    fields,
    ...(connectionMethods ? { connectionMethods } : {}),
  };
}
export type Manifest = {
  views: Array<{
    id: string;
    title: string;
    renderer: RendererKind;
    capability: string;
    kind?: string;
    description?: string;
    navigation?: {
      area: { id: string; label: string; order?: number };
      parent?: { capability: string };
    };
    databaseExplorer?: {
      databasesCapability: string;
      objectsCapability: string;
      databaseIdField: string;
      objectNameField: string;
      objectTypeField: string;
      tabs: Array<{
        id: string;
        label: string;
        capability: string;
        kind: "record-detail" | "record-list" | "code";
      }>;
    };
    columns?: Array<{ id: string; label: string; format?: string }>;
    actions?: Array<{ id: string; label: string; authorization: string }>;
    filters?: Array<{
      id: string;
      label: string;
      type: string;
      options?: Array<{ label: string; value: string }>;
    }>;
    fields?: Array<{
      id: string;
      label: string;
      description?: string;
      type:
        | "text"
        | "password"
        | "number"
        | "boolean"
        | "url"
        | "list"
        | "select";
      required?: boolean;
      placeholder?: string;
      options?: Array<{ label: string; value: string }>;
    }>;
    detail?: string;
    idField?: string;
  }>;
};
/** Stable, server-declared renderer kinds. The browser maps these to owned UI renderers. */
export type RendererKind =
  | "query"
  | "schema-browser"
  | "database-explorer"
  | "table-browser"
  | "topic-browser"
  | "message-browser"
  | "consumer-groups"
  | "object-browser"
  | "job-browser"
  | "record-list"
  | "record-detail"
  | "tree"
  | "metrics"
  | "action-form"
  | "log-stream"
  | "service-info";
export type Renderer = "query-workbench" | Exclude<RendererKind, "query">;
export const rendererMap: Record<RendererKind, Renderer> = {
  query: "query-workbench",
  "schema-browser": "schema-browser",
  "database-explorer": "database-explorer",
  "table-browser": "table-browser",
  "topic-browser": "topic-browser",
  "message-browser": "message-browser",
  "consumer-groups": "consumer-groups",
  "object-browser": "object-browser",
  "job-browser": "job-browser",
  "log-stream": "log-stream",
  "record-list": "record-list",
  "record-detail": "record-detail",
  tree: "tree",
  metrics: "metrics",
  "action-form": "action-form",
  "service-info": "service-info",
};
export function normalizeRenderer(kind: string): Renderer {
  return rendererMap[kind as RendererKind] ?? "record-list";
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${import.meta.env.BASE_URL}api/v1${path}`, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      ...init,
    });
  } catch {
    throw new ApiError(
      "DSUI API is unavailable. Check that the server is running.",
    );
  }
  if (!response.ok)
    throw new ApiError(
      (await response.json().catch(() => ({ message: response.statusText })))
        .message ?? response.statusText,
      response.status,
    );
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
/** With `refresh`, waits until every connection has been checked again. */
export async function getServices({ refresh = false } = {}) {
  const r = await request<Service[] | { data: Service[] }>(
    refresh ? "/services?refresh=true" : "/services",
  );
  return Array.isArray(r) ? r : r.data;
}
export function getSecretProviders() {
  return request<SecretProvider[]>("/secret-providers");
}
export function getSecretSuggestions(providerId: string, query: string) {
  return request<SecretSuggestions>(
    `/secret-providers/${encodeURIComponent(providerId)}/suggestions?q=${encodeURIComponent(query)}`,
  );
}
export async function getAdapters() {
  const r = await request<PublicAdapter[] | { data: PublicAdapter[] }>(
    "/adapters",
  );
  return (Array.isArray(r) ? r : r.data).map(adapterFromPublicAdapter);
}
export function getPluginCatalog() {
  return request<PluginCatalog>("/plugins");
}
export function getPluginPage(pluginId: string, pageId: string) {
  return request<PageDocument>(
    `/plugins/${encodeURIComponent(pluginId)}/pages/${encodeURIComponent(pageId)}`,
  );
}
export function getPluginSlots(
  slot: string,
  serviceIds: string[],
  options?: { pluginId?: string; slotIds?: string[] },
) {
  return request<{ items: PluginSlotResult[] }>(
    `/plugins/slots/${encodeURIComponent(slot)}`,
    { method: "POST", body: JSON.stringify({ serviceIds, ...options }) },
  );
}
export async function executePluginProcedure(
  pluginId: string,
  procedureId: string,
  input: unknown,
) {
  const result = await request<{ data: unknown }>(
    `/plugins/${encodeURIComponent(pluginId)}/procedures/${encodeURIComponent(procedureId)}`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
  return result.data;
}
/**
 * Declared resources for a plugin, with the freshness policy each was
 * registered with. The browser reads the interval from here, the same way it
 * does for an adapter, so a polled plugin resource needs no plugin-specific
 * polling path.
 */
export async function getPluginResources(pluginId: string) {
  const result = await request<{
    resources: {
      id: string;
      inputSchema?: unknown;
      refresh: RefreshStrategy;
    }[];
  }>(`/plugins/${encodeURIComponent(pluginId)}/resources`);
  return result.resources;
}

/** Runs one plugin resource's query. */
export async function executePluginResource(
  pluginId: string,
  resourceId: string,
  input: unknown,
) {
  const result = await request<{ data: unknown }>(
    `/plugins/${encodeURIComponent(pluginId)}/resources/${encodeURIComponent(resourceId)}`,
    { method: "POST", body: JSON.stringify(input) },
  );
  return result.data;
}

export async function getServicePages(id: string) {
  return request<{
    pages: Array<{ path: string }>;
    navigation?: AdapterNavigation;
  }>(`/services/${id}/pages`);
}
export async function getPage(serviceId: string, path: string) {
  return request<PageDocument>(
    `/services/${serviceId}/page?path=${encodeURIComponent(path)}`,
  );
}
export async function executeResource(
  serviceId: string,
  resourceId: string,
  input: unknown,
) {
  return request<{ data: unknown }>(
    `/services/${serviceId}/resources/${resourceId}`,
    {
      method: "POST",
      body: JSON.stringify({ input }),
    },
  );
}
export async function executeAction(
  serviceId: string,
  actionId: string,
  input: unknown,
) {
  return request<
    { status: "success"; data: unknown } | { status: "error"; message: string }
  >(`/services/${serviceId}/actions/${actionId}`, {
    method: "POST",
    body: JSON.stringify({ input }),
  });
}
export async function deleteService(id: string) {
  await request<void>(`/services/${id}`, { method: "DELETE" });
  window.dispatchEvent(new Event(SERVICE_CONNECTIONS_CHANGED));
}
/** @deprecated The server no longer serves capability manifests. */
export async function getManifest(id: string): Promise<Manifest> {
  return request<Manifest>(`/services/${id}/manifest`);
}
export async function createService(input: unknown) {
  const service = await request<Service>("/services", {
    method: "POST",
    body: JSON.stringify(input),
  });
  window.dispatchEvent(new Event(SERVICE_CONNECTIONS_CHANGED));
  return service;
}
export async function testService(input: unknown) {
  return request<HealthStatus>("/services/test", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
/** @deprecated The server no longer executes capabilities. Use executeResource/executeAction. */
export async function runOperation(
  serviceId: string,
  capability: string,
  input: unknown,
) {
  return request<{
    data: unknown;
    nextCursor?: string;
    warnings?: string[];
    columns?: string[];
    folders?: string[];
  }>(`/services/${serviceId}/capabilities/${capability}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
/**
 * Who the caller is, if anyone.
 *
 * Returns null rather than throwing when nobody is signed in, so a caller can
 * branch on it. With no authentication plugin installed the server reports the
 * local owner.
 */
export async function currentPrincipal() {
  return request<{ id: string; role: string } | null>("/auth/me");
}

export function authenticationEntry() {
  return request<
    | { mode: "none" }
    | { mode: "unavailable" }
    | { mode: "plugin"; pluginId: string; pageId?: string }
  >("/auth/entry");
}
export function titleFor(id: string) {
  return (
    (
      {
        query: "Query",
        "schema-browser": "Catalogs",
        "table-browser": "Tables",
        "topic-browser": "Topics",
        "message-browser": "Messages",
        "consumer-groups": "Consumer groups",
        "object-browser": "Objects",
        "job-browser": "Jobs",
        "log-stream": "Logs",
      } as Record<string, string>
    )[id] ?? id.replaceAll("-", " ")
  );
}

export function getSettings() {
  return request<import("@northgraindata/dsui-core").SettingsSnapshot>(
    "/settings",
  );
}
export function saveSettings(
  scope: "installation" | "preferences",
  revision: number,
  value: unknown,
) {
  return request<import("@northgraindata/dsui-core").SettingsSnapshot>(
    `/settings/${scope}`,
    {
      method: "PUT",
      body: JSON.stringify({ revision, value }),
    },
  );
}
export function getSettingsSystem() {
  return request<import("@northgraindata/dsui-core").SettingsSystem>(
    "/settings/system",
  );
}

/** A DSUI agent: a customer-side connector that carries traffic into a private network. */
export type Connector = {
  id: string;
  name: string;
  createdAt: string;
  revokedAt: string | null;
  lastConnectedAt: string | null;
  lastSeenAt: string | null;
  online: boolean;
  activeStreams: number;
  info: {
    version?: string;
    hostname?: string;
    os?: string;
    arch?: string;
    observedIp?: string;
    localAddrs?: string[];
    targets?: string[];
  };
  services: { id: string; name: string }[];
};
export type ConnectorWithToken = { connector: Connector; token: string };
export type TargetTest =
  | { ok: true; ms: number }
  | { ok: false; code: string; message: string; ms: number };

/** Reserved connection key naming the agent a service goes through. */
export const CONNECTOR_KEY = "__connector";

export function getConnectors() {
  return request<Connector[]>("/connectors");
}
export function createConnector(name: string) {
  return request<ConnectorWithToken>("/connectors", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}
export function renameConnector(id: string, name: string) {
  return request<Connector>(`/connectors/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}
export function rotateConnector(id: string) {
  return request<ConnectorWithToken>(`/connectors/${id}/rotate`, {
    method: "POST",
  });
}
export function revokeConnector(id: string) {
  return request<Connector>(`/connectors/${id}/revoke`, { method: "POST" });
}
export function deleteConnector(id: string) {
  return request<void>(`/connectors/${id}`, { method: "DELETE" });
}
export function testConnectorTarget(id: string, target: string) {
  return request<TargetTest>(`/connectors/${id}/test-target`, {
    method: "POST",
    body: JSON.stringify({ target }),
  });
}
