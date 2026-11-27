---
"@northgraindata/dsui-adapter-dbt": patch
---

Fix dbt Cloud connections against the shapes in dbt's API specification.

- Numeric run statuses and entity states, a job's schedule object, a project's repository object and artifact paths no longer fail to parse.
- Lists page with `limit` and `offset`.
- Runs are read newest first, so recent runs and the health check no longer look at the oldest ones. At most the newest 500 are read.
- A run's cause comes from its trigger, and its logs from its steps.
