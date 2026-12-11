# BigQuery adapter

Queries, a catalog and SQL for one Google Cloud project, over the BigQuery REST API.

## Connection

Use a service account key file, or Application Default Credentials.

- `projectId`: the project whose jobs and datasets are shown, and which pays for queries.
- `location`: where the datasets are, `US` by default.
- `maximumBytesBilled`: a query that would bill more is refused, 1 TiB by default.
- `readOnly`: only `SELECT` statements run, as BigQuery's dry run classifies them.

## Roles

`BigQuery Data Viewer` and `BigQuery Job User` are enough to browse and query.
Add `BigQuery Resource Viewer` to see everyone's queries.
