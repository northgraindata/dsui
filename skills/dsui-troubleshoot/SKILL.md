---
name: dsui-troubleshoot
description: Diagnose and fix DSUI runtime, configuration, adapter, plugin, encryption, and Docker issues. Use when DSUI fails to start, dsui.yaml is not loading, an adapter or plugin fails to build or connect, DSUI_MASTER_KEY errors occur, or services show unhealthy in Docker Compose.
---

# DSUI Troubleshooting

Run through this diagnostic checklist in order before guessing or rewriting configs.

## 1. Configuration and state paths

- **Verify `dsui.yaml` discovery**:
  - Local CLI (`npx @northgraindata/dsui`) loads `./dsui.yaml` from the current working directory if present.
  - Docker / custom setups read `DSUI_CONFIG` (e.g. `/etc/dsui/dsui.yaml`). Confirm the file is mounted and readable inside the container.
- **Check state directory**:
  - Local runs store state in `~/.local/share/dsui`.
  - Docker deployments should mount a persistent volume (e.g. `dsui-data:/data`) and configure data paths accordingly.

## 2. Encryption and `.master-key`

- Connections added through the UI are encrypted using `~/.local/share/dsui/.master-key` (generated on first local run) or `DSUI_MASTER_KEY`.
- **Symptom**: Decryption fails or UI-added connections break after container recreation or moving state.
  - **Fix**: Ensure `.master-key` is persisted with the data directory, or set `DSUI_MASTER_KEY` consistently across restarts/replicas.

## 3. Adapter or plugin build & host errors

Adapters and plugins execute in isolated subprocesses (`adapter-host` / plugin host) and may be built from `source: git` or `source: local`.

Check these common causes:
1. **API version mismatch**: Verify `ADAPTER_API_VERSION` (or `PLUGIN_API_VERSION`) in the extension matches the running DSUI host version.
2. **Missing runtime executables**: Adapters that shell out to a CLI (such as `dbt`) require that binary to exist in the same host/container image running DSUI.
3. **Stale or unreachable `source: git`**: Check network access, `repository` URL, `ref`, and `path` in `dsui.yaml`.
4. **Local path resolution**: Relative `path` in `source: local` resolves relative to `dsui.yaml` / working directory — verify inside Docker that the local extension directory is actually mounted into the container.

## 4. Docker Compose networking

- **Symptom**: Service health check fails with `ECONNREFUSED` or connection timeout in Docker.
  - **Fix**: Never use `localhost` or `127.0.0.1` in `dsui.yaml` to reach another container. Use the Compose service name (e.g. `host: clickhouse`, `host: postgres`) on the shared Compose network.
- **Symptom**: File-based database (e.g. DuckDB) cannot open path.
  - **Fix**: Confirm the file's parent directory is mounted as a volume at the exact `path` specified in `connection.path` (e.g. `/data/warehouse.duckdb`).

## 5. Escalation bundle

If the issue persists, collect (with secrets/API keys redacted):
1. DSUI version (`npx @northgraindata/dsui --version` or image tag)
2. Relevant `dsui.yaml` snippet (`adapters`, `plugins`, `services` without credentials)
3. Exact `adapter-host` / server logs around the failure
4. Docs reference: `https://dsui.northgraindata.com/docs/llms.txt`
