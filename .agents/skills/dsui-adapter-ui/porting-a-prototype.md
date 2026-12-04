# Build an approved prototype for real

The approved prototype in `apps/gallery/src/prototype/<adapter>` is the specification.
The built page shows the same pages, sidebar, look and behaviour.
Where the tool's API cannot deliver something, say so and decide with the maintainer.
Do not invent a substitute, and do not keep old pages the prototype does not have.

A page is not done because it is assembled from components with the right names.
It is done when you have looked at both pages side by side and can explain every difference.

## Work on one page at a time

Finish all the steps below for one page before you start the next.

### 1. Read the prototype's code

Open the page's source, not only its screenshot.
It tells you the columns, filters, states, hover content, links, dialogs and empty states.

Write down every element on the page, and for each one say which of these it is:

| Element is | What you do |
| --- | --- |
| Already a shared component | Use it. |
| A shared component that looks or behaves differently | Change the shared component. |
| Missing, and any adapter could use it | Add it to the SDK. |
| Meaningful only for this tool | Keep it in the adapter. |

### 2. Write the fixtures first

Copy the prototype's data into `packages/adapter-<id>/fixtures/fixtures.ts`, in the shape of each resource's output.
Cover every resource the page reads.

Generated data cannot be compared with a design.
It shows placeholder names and equal tones, it can leave out filters that come from data, and a `Collection` used as a condition repeats its content for every generated row.

### 3. Build it

Search `packages/adapter-sdk/src/components/primitives/` and `components/ui/` before you create anything.
Also search by what the thing does: a tab bar, a status pill, a split bar, a copy button and a paged list already exist.

- One element has one look. Change the component instead of adding a variant.
- Breaking changes to shared components are accepted. Update every caller in the same change.
- Never copy a shared component into an adapter or into a new component to restyle it.
- A new component uses the existing parts inside it: `Panel`, `StatusPill`, `StatusDot`, `Segments`, `TabList`, `CodeBlock`, `Callout`, `copyText` and the `dsui-ui` controls.
- Do not put a framed component inside a framed section.
- For active/running durations (running queries, active sessions, running jobs/DAGs), use `LiveDuration` (`since` on `StatTile` / `SummaryItem` or `format: "duration"` on `TableColumn`) so elapsed time ticks every second (`MM:SS`, whole seconds, no milliseconds) on the client without extra server polling.
- Overview KPI / metric resources default to polling every 2 seconds (`intervalMs: 2_000` or `poll("2s")`) so metric cards stay live.
- Write CSS one declaration per line, with color and spacing tokens.
- A new primitive needs a registry entry, a docs JSON file in `apps/docs/src/content/components/` and a link in `apps/docs/content/docs/build/components/index.mdx`.
- A custom adapter component that uses React hooks must be a file directly in `src/components/`. In a subfolder it is loaded from the external bundle and fails with `Invalid hook call`.

### 4. Compare

```bash
bun run fixtures:build
bun run gallery:dev
bun run --cwd apps/gallery compare <adapter> <prototype path> <built path> <out.png>
```

Open the image and look at it.
Go through it from top to bottom: header, actions, filters, column names, each cell, icons, tones, spacing, frames, footer.
List the differences, fix them and compare again.
Repeat until each difference that is left has a reason you can state.

Then compare what a screenshot of the first view does not show: every tab, an opened row, a dialog, a hover, a detail page, an empty list and a failure.
Check a 360 px wide window.

### 5. Use it on a real instance

Start the tool and a DSUI server, and click every control.
Fixtures cannot show that an action works, that a filter reaches the tool or that real data fits.
Restart the server after you change adapter code.
After the last build, reload the pages once more before you say they work.

### 6. Run the checks

```bash
bun run format:check
bunx biome check . --diagnostic-level=error
bun run lint:css
bun run typecheck
bun run test
bun run build
bun run test:ui
```

Read the exit code of each command, not only the end of its output.
Add tests for new logic and a changeset.

### 7. Report

Say what you built, how you checked it and what you did not check.
List every remaining difference from the prototype and everything the API cannot do.
Never call a page done when you have not compared it.

## Work beside another agent

Only one agent changes shared SDK code at a time.
Before you start, run `git status`, and do not edit, format or revert files you did not change.
