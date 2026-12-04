---
"@northgraindata/dsui-adapter-airflow": minor
"@northgraindata/dsui-adapter-sdk": minor
---

Airflow has a Runs page with the runs of every DAG: counts by state, run type and time range filters, duration bars, retrying a failed run's failed tasks and terminating one that runs or waits. The sidebar counts DAGs whose latest run failed and pools with no free slot, and the Users page is removed. Sidebar items can declare such a `count`, and records tables have `status` and `bar` cells.
