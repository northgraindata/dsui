---
name: dsui-adapter-dev
description: Build and test external DSUI adapters using @northgraindata/dsui-adapter-sdk. Use when creating a new DSUI adapter, defining defineAdapter, defineResource, defineAction, or definePage, designing adapter UI pages with DSUI primitives, or writing custom browser components for an adapter.
---

# DSUI Adapter Development

Build typed integrations for external tools using `@northgraindata/dsui-adapter-sdk`.

## 1. Scaffold and contract

Install the SDK in your adapter package:

```sh
bun add @northgraindata/dsui-adapter-sdk
```

Recommended file layout:
- `src/context.ts` — Zod connection schemas and `createContext`
- `src/resources.ts` — `defineResource` (reads) and `defineAction` (validated mutations)
- `src/components.ts` — `defineComponent` server composites and browser component references
- `src/pages.ts` — `definePage` views composed from SDK primitives
- `src/adapter.ts` — `defineAdapter` composition root (`metadata`, `connectionMethods`, `health`, `resources`, `actions`, `pages`)

### Runtime contract checklist
- Set `metadata.id`, `metadata.name`, `metadata.version`, and `metadata.presentation` (for catalog display).
- Declare `connectionMethods` with Zod schemas so DSUI can validate config in both `dsui.yaml` and the connection UI.
- Implement `health` using `healthReport` and `reachabilityCheck` (or tool-specific checks) with a sensible `latencyBudgetMs`.
- Ensure `ADAPTER_API_VERSION` compatibility with your target DSUI host; adapters run inside an `adapter-host` subprocess.

## 2. Design adapter UI (the DSUI way)

Follow these rules when designing `pages.ts` and `components.ts`:

1. **Plan pages by user question**: Every page should answer a concrete operator question or support a real workflow. Drop pages that only exist because another tool has them.
2. **Compose with SDK primitives first**: Build pages from `@northgraindata/dsui-adapter-sdk` primitives (`PageHeader`, `Section`, `Stack`, `Grid`, `Table`, `DataPreview`, `SqlWorkbench`, `ColumnsPanel`, `Lineage`, `RunGrid`, `FailureCards`, `KeyValue`, `SummaryList`, `CodeBlock`, `Callout`, `Tabs`, `SplitPane`, `Form`).
3. **Critical external styling rule**: External adapter bundles **cannot ship CSS files**, and Tailwind only emits classes already present in the DSUI host app. For any custom browser component (`defineComponent({ id, path: "./components/..." })`):
   - Compose built-in primitives or host UI patterns wherever possible.
   - When custom styling is needed, use **inline styles** referencing DSUI CSS tokens (`var(--color-*)`, `var(--spacing-inline)`, `var(--spacing-compact)`, `var(--spacing-component)`, `var(--spacing-section)`). Never hardcode raw hex colors.
4. **Layout & responsiveness contract**:
   - Containers (`Stack`, `Grid`, `Section`) own the gaps between children; child components never set outer margins.
   - Allow grid and flex items to shrink (`min-width: 0`) so long names wrap or truncate instead of overflowing the page. Put wide tables in their own scroll container.
   - Always handle empty, loading, error, and large-list states cleanly.
   - Keep UI copy focused on the domain — never expose internal adapter/SDK mechanics in user-facing labels.

## 3. Test locally in DSUI

1. Point `dsui.yaml` at your local adapter directory:
   ```yaml
   adapters:
     my-tool:
       source: local
       path: ./path/to/my-adapter
   ```
2. Run `npx @northgraindata/dsui` in the directory with `dsui.yaml` to build and mount the adapter in `adapter-host`.
3. Write unit tests for `createContext`, resource queries, action validation, and `health`.

## 4. Authoritative API references

Fetch the latest SDK docs instead of guessing signatures:
- Overview & tutorial: `https://dsui.northgraindata.com/docs/adapter-sdk/overview.md`, `https://dsui.northgraindata.com/docs/adapter-sdk/tutorial.md`
- Pages & components: `https://dsui.northgraindata.com/docs/adapter-sdk/pages.md`
- Resources, actions & connections: `https://dsui.northgraindata.com/docs/adapter-sdk/resources.md`, `https://dsui.northgraindata.com/docs/adapter-sdk/actions.md`, `https://dsui.northgraindata.com/docs/adapter-sdk/connections-and-context.md`
- Full docs index: `https://dsui.northgraindata.com/docs/llms.txt`
