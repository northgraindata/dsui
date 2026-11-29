---
"@northgraindata/dsui-adapter-shaper": minor
"@northgraindata/dsui-adapter-sdk": minor
---

Redesign the Shaper adapter around an API key.
Dashboards are drawn by Shaper's own embed script in an isolated frame, so the reader's browser must reach Shaper; set the new `publicUrl` connection field when it uses another address than DSUI's server.
Add live preview while editing SQL, moving dashboards between folders, and downloading SQL results.
Breaking: the `userEmail` and `userPassword` connection fields and the `share-dashboard` action are removed, and a task's page is now `/tasks/:id`.
Change who can see a dashboard in Shaper.
The SDK adds `SqlWorkbench`, hidden fields in forms, per-row link paths and a location trail for paged tables, and fixes a row opening when one of its menu items is chosen.
`CodeBlock` also highlights YAML.
