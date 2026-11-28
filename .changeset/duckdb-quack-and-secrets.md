---
"@northgraindata/dsui-adapter-duckdb": patch
---

Make the Quack connection work, and fix two bugs that affected every method.

With Quack, tables and columns were listed as empty, and the overview, storage, previews and SQL against the server's tables failed.
Every statement now runs on the server.
Creating a secret failed with a syntax error because its options had no commas, which also broke connection methods that pass storage credentials.
The engine version was reported as empty.
