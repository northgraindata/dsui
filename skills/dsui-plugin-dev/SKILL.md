---
name: dsui-plugin-dev
description: Build DSUI plugins using @northgraindata/dsui-plugin-sdk. Use when extending DSUI with workspace pages, navigation entries, UI slots or overlays, typed procedures, actions, resources, stores, or background jobs.
---

# DSUI Plugin Development

Extend DSUI beyond individual service adapters using `@northgraindata/dsui-plugin-sdk`.

## 1. When to build a plugin vs an adapter

- **Adapter** (`@northgraindata/dsui-adapter-sdk`): Integrates a specific external service/database/orchestrator into `services` in `dsui.yaml`.
- **Plugin** (`@northgraindata/dsui-plugin-sdk`): Adds cross-stack workspace capabilities — global pages, sidebar navigation, UI slots on existing views, stores, scheduled jobs, or host-wide procedures.

## 2. Core plugin structure

Install the SDK:

```sh
bun add @northgraindata/dsui-plugin-sdk
```

Define the plugin entry point with `definePlugin`:

```ts
import {
  definePlugin,
  PLUGIN_API_VERSION,
  z,
} from "@northgraindata/dsui-plugin-sdk";

export default definePlugin({
  metadata: {
    id: "my-plugin",
    name: "My Plugin",
    version: "1.0.0",
    apiVersion: PLUGIN_API_VERSION,
    category: "Monitoring", // optional sidebar group; defaults to "Extensions"
    // iconUrl: "data:image/svg+xml;base64,...", // prefer self-contained data URL
  },
  configSchema: z.object({}),
  setup(registry) {
    // Register pages, navigation, slots, procedures, resources, actions, stores, jobs
  },
});
```

## 3. Key implementation rules

- **Permissions**: Every `registry.procedure` and `registry.action` must declare an explicit `permission` (e.g. `"inspect"`) and Zod `input`/`output` schemas.
- **Sidebar presentation**:
  - Set `metadata.category` to group navigation entries alphabetically; leave blank for `Extensions`.
  - Prefer a self-contained `data:` URL for `metadata.iconUrl` so icons work when DSUI is mounted behind a path prefix without extra requests.
- **Shared UI primitives**: Compose plugin pages from the same page primitives exposed by the SDK so plugins match the host workspace look and layout contract.
- **Custom browser components**: Just like external adapters, external plugin bundles should not rely on unbundled CSS files or arbitrary Tailwind classes missing from the host. Use SDK primitives or inline styles with `--color-*` and `--spacing-*` CSS variables.
- **Service catalog access**: Trusted plugins can inspect configured services via `context.services.list(...)` and `context.plugins.get(...)` subject to caller permissions.

## 4. Test locally in DSUI

Load your local plugin in `dsui.yaml`:

```yaml
plugins:
  my-plugin:
    source: local
    path: ./path/to/my-plugin
    enabled: true
    config: {}
```

Run `npx @northgraindata/dsui` to verify registration, navigation placement, slot rendering, and procedure execution.

## 5. Authoritative API references

- Overview & tutorial: `https://dsui.northgraindata.com/docs/plugin-sdk/overview.md`, `https://dsui.northgraindata.com/docs/plugin-sdk/tutorial.md`
- Pages & slots: `https://dsui.northgraindata.com/docs/plugin-sdk/pages.md`, `https://dsui.northgraindata.com/docs/plugin-sdk/slots-and-overlays.md`
- Procedures, stores & jobs: `https://dsui.northgraindata.com/docs/plugin-sdk/actions.md`, `https://dsui.northgraindata.com/docs/plugin-sdk/stores.md`, `https://dsui.northgraindata.com/docs/plugin-sdk/jobs.md`
- Testing & host capabilities: `https://dsui.northgraindata.com/docs/plugin-sdk/testing.md`, `https://dsui.northgraindata.com/docs/plugin-sdk/host-capabilities.md`
