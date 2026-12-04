---
"@northgraindata/dsui-adapter-sdk": minor
"@northgraindata/dsui-plugin-sdk": minor
---

Actions can declare `safe: true` when running them loses nothing and can be undone.
The AI assistant now holds every action until its user approves it.
In "Allow safe" mode only actions without that declaration wait.
