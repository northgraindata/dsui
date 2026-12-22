# Keewano adapter

Event types, SQL, Lua and reports for one Keewano project, over the Keewano REST API.

## Connection

- `token`: a personal access token (`kwpat-…`) from Settings → API Keys. A project API key only writes events and will not work.
- `projectId`: the project to read.

## Limits

- A result over 1 MiB is not shown.
- A query is waited for up to 150 seconds.
- The Lua page sends no parameters or filters.
- Events are not ingested, and past queries are not listed or canceled.

## Investigation resources

`behavior-digest`, `data-table`, the engagement, economy and progression reports and `query-guide` call Keewano's MCP server (`src/mcp.ts`) with the connection's token. The project is always the connection's one, and `save_report` is not called. A pending answer is asked for again for up to 150 seconds; no live query has been slow enough to exercise that.
