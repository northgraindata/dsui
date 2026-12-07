---
name: dsui-setup
description: Install, configure, and manage DSUI (Data Stack UI) workspaces and data stacks. Use when setting up DSUI locally with npx, deploying with Docker Compose, writing or updating dsui.yaml (adapters, services, plugins, AI assistant), or connecting data tools and official DSUI integrations.
---

# DSUI Setup and Data Stack Configuration

Set up DSUI and configure connected data tools in `dsui.yaml`.

## 1. Choose the deployment mode

| Mode | Best for | Entry point |
| --- | --- | --- |
| Local host CLI | Local dev, local files (DuckDB, local dbt projects) | `npx @northgraindata/dsui` |
| Docker Compose | Isolated, reproducible team or container stacks | `ghcr.io/northgraindata/dsui:latest` |

### Local CLI
- Run `npx @northgraindata/dsui` in the directory containing `dsui.yaml`.
- Local state and `.master-key` (for encrypting UI-added connections) live in `~/.local/share/dsui`.
- For controlled deployments, set `DSUI_MASTER_KEY` explicitly instead of relying on the generated file.

### Docker Compose
- Mount `dsui.yaml` (set `DSUI_CONFIG=/etc/dsui/dsui.yaml`) and persist `/data`.
- Expose port `4192` (`4192:4192`).
- If an adapter requires a CLI or runtime executable (for example `dbt`), provide it in the container image used to run DSUI.
- Always reference sibling containers by their Compose service name (never `localhost`).

## 2. Structure `dsui.yaml`

`dsui.yaml` has three top-level sections: `adapters`, `plugins`, and `services`.

```yaml
adapters:
  duckdb:
    package: "@northgraindata/dsui-adapter-duckdb"
  custom-tool:
    source: local # or git
    path: ./packages/adapter-custom

plugins:
  ai-agent:
    package: "@northgraindata/dsui-plugin-ai-agent"
    enabled: true
    config:
      model:
        provider: openai # openai | anthropic | gateway | openrouter
        id: gpt-4o
        apiKey: "${DSUI_AGENT_API_KEY}"

services:
  - id: analytics
    adapter: duckdb
    name: Analytics warehouse
    connection:
      method: memory # or file, structured, etc. depending on adapter
```

### Adapter source forms
1. **Published package**: `package: "@northgraindata/dsui-adapter-<id>"`
2. **Local directory**: `source: local` + `path: ./path/to/adapter`
3. **Git repository**: `source: git` + `repository: "git+https://..."` + `ref: main` + optional `path`

## 3. Official integrations

DSUI regularly adds new adapters. Never rely on memory for the list of supported integrations or their connection fields:

1. Fetch the live integrations catalog from `https://dsui.northgraindata.com/docs/integrations.md` (or `https://dsui.northgraindata.com/docs/llms.txt`) to see all currently supported adapters.
2. Fetch `https://dsui.northgraindata.com/docs/integrations/<id>.md` for each service you are configuring to get its exact `connection` schema, authentication options, and required runtime binaries.
- Quickstart & Docker: `https://dsui.northgraindata.com/docs/getting-started/quickstart.md`, `https://dsui.northgraindata.com/docs/getting-started/docker.md`

## 4. Verify the setup

1. Start DSUI (`npx @northgraindata/dsui` or `docker compose up -d`).
2. Open `http://localhost:4192` and confirm each configured service appears in the sidebar and passes its health check.
3. If an adapter fails to build or a service shows unhealthy, load the `dsui-troubleshoot` skill.
