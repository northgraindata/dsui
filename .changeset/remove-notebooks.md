---
"@northgraindata/dsui-adapter-sdk": minor
"@northgraindata/dsui-plugin-sdk": minor
"@northgraindata/dsui-adapter-duckdb": minor
---

Remove notebooks.
The DuckDB adapter no longer has Notebooks pages, and the `Notebook` and `NotebookCatalog` components and their types are gone from both SDKs.
This breaks adapters that use them.
