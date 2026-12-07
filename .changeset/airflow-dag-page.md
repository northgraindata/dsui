---
"@northgraindata/dsui-adapter-airflow": minor
"@northgraindata/dsui-adapter-sdk": minor
---

Redesign Airflow's DAG page. A run grid shows the latest runs against the tasks, with the chosen run's timeline and graph, each task's log, clearing a task or a run, the assets the DAG waits for and writes, and its source with when it was last parsed. The Runs, Tasks and Details tabs are replaced by these. The SDK adds the `RunGrid` component, `PageHeader` breadcrumbs and facts, and a `file` variant of `CodeBlock`.
