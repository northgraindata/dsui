---
"@northgraindata/dsui-adapter-dbt": patch
---

Stop reporting a successful run after `dbt docs generate`.

`compile`, `docs generate`, `show`, `run-operation` and `clone` write `run_results.json` without building or testing anything, so after a failed build the overview, run list, lineage and signals showed success.
Those results are no longer read as a run.
A push service accepts such an upload and keeps the last real results.
The artifact explorer still shows the file as it is.
