---
"@northgraindata/dsui-adapter-sdk": minor
---

Rebuild the dbt adapter's Overview, Catalog, Tests, Runs and Jobs pages and their detail pages on dbt's artifacts, for dbt Cloud, local and pushed projects.
dbt Cloud now reads the artifacts its runs kept.
Local runs made in a terminal stay in the history when the next command replaces `run_results.json`.
The SDK adds a `split` column format, records tables read without paging, and `shownWhen` for sidebar pages that only some connections have.
Adapters loaded from configuration can answer with more than 256 KB.
dbt gains a Docs section with a shareable link and an HTML export, a whole-project lineage view, new Artifacts pages, and run actions on resources, tests, runs and jobs.
Table row actions can save the file an action returns, and `Link` is styled as a link.
An adapter route no longer fails at random with a large upload, such as a manifest pushed from CI.
The web app is rebuilt when an adapter component it compiles changes, rather than taken from the build cache.
`CodeBlock` is a titled panel that highlights SQL and numbers lines, a header fact can link to a page, and the new `Callout` states what went wrong. Code is no longer drawn with ligatures.
**Breaking:** `Tabs` has one look; its `variant` prop is removed.
Adapters' own components can use the shared `TabList`, `Panel`, `StatusPill`, `StatusDot`, `Segments`, run history and `copyText`.
States have one set of names, with a new `skipped` tone.
