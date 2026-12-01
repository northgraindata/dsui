/*
 * Ported from the approved prototype. An adapter's browser code ships no
 * stylesheet, so the rules travel as text, all under .dbt-docs.
 */
export const docsStyles = `
.dbt-docs {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  min-width: 0;
  color: var(--color-primary);
  font-size: 13px;
}
.dbt-docs button {
  font: inherit;
}
:where(.dbt-docs button:not([class*="inline-flex"])) {
  border: 0;
  background: transparent;
  color: inherit;
  padding: 0;
  text-align: left;
  cursor: pointer;
}
.dbt-docs :where(h1, h2, h3, p, dl, dd) {
  margin: 0;
}
.dbt-docs small {
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-docs .ax-muted {
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-docs .ax-grow {
  flex: 1;
}
.dbt-docs .db-art {
  display: block;
  flex: none;
  border-radius: 22%;
}
.dbt-docs .db-logo {
  display: block;
  flex: none;
  object-fit: contain;
}
.dbt-docs .ax-link {
  color: var(--color-text-link);
  font-size: 12px;
}
.dbt-docs .ax-avatar {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--color-action), var(--color-info));
  color: var(--color-accent-foreground);
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
}
.dbt-docs .ax-search {
  display: flex;
  gap: 8px;
  align-items: center;
  max-width: 340px;
  padding: 0 12px;
  height: 36px;
  border: 1px solid var(--color-border-strong);
  border-radius: 10px;
  color: var(--color-muted);
  background: var(--color-surface);
}
.dbt-docs .ax-search:focus-within {
  border-color: var(--color-focus);
}
.dbt-docs .ax-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-primary);
  font: inherit;
}
.dbt-docs .ax-chip-tag {
  display: inline-block;
  flex: none;
  padding: 1px 7px;
  border: 1px solid color-mix(in srgb, var(--color-text-link) 28%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--color-text-link) 11%, transparent);
  color: var(--color-text-link);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 15px;
  white-space: nowrap;
}
.dbt-docs button.ax-chip-tag:hover {
  border-color: var(--color-text-link);
  background: color-mix(in srgb, var(--color-text-link) 20%, transparent);
}
.dbt-docs .db-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.dbt-docs .ax-markdown {
  color: var(--color-secondary);
  font-size: 13px;
  line-height: 1.65;
}
.dbt-docs .ax-markdown h2 {
  margin: 0 0 8px;
  color: var(--color-primary);
  font-size: 19px;
}
.dbt-docs .ax-markdown h3 {
  margin: 16px 0 6px;
  color: var(--color-primary);
  font-size: 14px;
}
.dbt-docs .ax-markdown p,
.dbt-docs .ax-markdown ul {
  margin: 0 0 10px;
}
.dbt-docs .ax-markdown pre {
  margin: 0 0 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-canvas);
  font-size: 12px;
  overflow: auto;
}
.dbt-docs .ax-markdown ul {
  padding-left: 20px;
  list-style: disc;
}
.dbt-docs .ax-markdown code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--color-control);
  font-size: 0.92em;
}
.dbt-docs .db-source {
  display: flex;
  max-height: min(640px, 70dvh);
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: 9px;
  background: var(--color-canvas);
}
.dbt-docs .db-source pre {
  flex: 1;
  margin: 0;
  padding: 10px 16px;
  color: var(--color-text-soft);
  font:
    12px / 1.75 ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
  white-space: pre;
}
.dbt-docs .db-source .db-source-numbers {
  position: sticky;
  left: 0;
  flex: none;
  padding-inline: 16px 14px;
  border-right: 1px solid var(--color-border);
  background: var(--color-canvas);
  color: var(--color-text-faint);
  text-align: right;
  user-select: none;
}
.dbt-docs .db-state {
  display: grid;
  gap: 8px;
  justify-items: center;
  padding: 48px 16px;
  color: var(--color-muted);
  text-align: center;
}
.dbt-docs.db-modal {
  gap: 16px;
}
.dbt-docs.db-modal section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.dbt-docs.db-modal h3 {
  font-size: 13px;
}
.dbt-docs.db-modal p {
  color: var(--color-muted);
  font-size: 12px;
}
.dbt-docs .db-scope {
  display: flex;
  gap: 6px;
  align-items: center;
  margin: 0;
  padding: 0;
  border: 0;
}
.dbt-docs .db-scope legend {
  position: absolute;
  clip-path: inset(50%);
}
.dbt-docs [aria-pressed="true"] {
  border-color: var(--color-accent);
  background: var(--color-selected);
}
.dbt-docs.db-modal footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.db-mark {
  position: relative;
  display: inline-grid;
  margin-right: 3px;
  flex: none;
  place-items: center;
  border-radius: 28%;
  background: color-mix(in srgb, var(--type) 18%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--type) 40%, transparent);
  color: var(--type);
}
/* The logo hangs off the corner, so the type's glyph stays centred. */
.db-brand {
  position: absolute;
  right: -7px;
  bottom: -6px;
  display: grid;
  place-items: center;
  padding: 1px;
  border-radius: 4px;
  background: var(--color-surface);
  box-shadow: 0 0 0 1px var(--color-border-strong);
}
.db-hero {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: 12px;
  padding: 18px 24px 30px;
  border: 1px solid
    color-mix(in srgb, var(--color-accent) 28%, var(--color-border));
  border-radius: 20px;
  background:
    radial-gradient(
      620px 260px at 50% -40px,
      color-mix(in srgb, var(--color-accent) 30%, transparent),
      transparent
    ),
    radial-gradient(
      color-mix(in srgb, var(--color-border-strong) 70%, transparent) 1px,
      transparent 1px
    )
    0 0 / 22px 22px,
    var(--color-surface);
  text-align: center;
}
.db-hero-top {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  align-items: center;
  justify-self: stretch;
}
.db-hero h1 {
  margin: 2px 0 0;
  font-size: 34px;
  letter-spacing: -0.02em;
}
.db-hero > p {
  max-width: 52ch;
  margin: 0;
  color: var(--color-secondary);
  font-size: 15px;
}
.db-hero .db-search {
  width: min(640px, 100%);
  margin-top: 8px;
}
.db-search {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.db-search > .ax-search {
  box-sizing: border-box;
  width: 100%;
  max-width: none;
  height: 36px;
}
.db-search[data-large="true"] > .ax-search {
  height: 50px;
  padding-inline: 16px;
  border-radius: 14px;
  background: var(--color-canvas);
  box-shadow: 0 12px 36px rgb(0 0 0 / 35%);
}
.db-search[data-large="true"] input {
  font-size: 14.5px;
}
.db-results {
  max-height: 360px;
  overflow-y: auto;
  text-align: left;
}
.db-search[data-large="true"] .db-results {
  position: absolute;
  z-index: 20;
  top: 58px;
  right: 0;
  left: 0;
  padding: 6px;
  border: 1px solid var(--color-border-strong);
  border-radius: 14px;
  background: var(--color-surface-raised);
  box-shadow: 0 22px 50px rgb(0 0 0 / 50%);
}
.dbt-docs .db-results button {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  padding: 7px 9px;
  border-radius: 9px;
  text-align: left;
}
.dbt-docs .db-results button[data-active="true"] {
  background: var(--color-selected);
}
.db-results button > span:last-child {
  display: grid;
  min-width: 0;
}
.db-results strong,
.db-results small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.db-results p {
  margin: 0;
  padding: 10px;
  color: var(--color-muted);
  font-size: 12px;
}
.db-hero-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}
.dbt-docs .db-hero-chips button {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  padding: 5px 13px 5px 9px;
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-surface-raised) 80%, transparent);
  color: var(--color-secondary);
  font-size: 12.5px;
}
.dbt-docs .db-hero-chips button:hover {
  border-color: var(--color-accent);
  color: var(--color-primary);
}
.db-hero-chips b {
  color: var(--color-primary);
}
.db-hero-chips .db-mark {
  margin: 0;
}
.db-section-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: space-between;
  align-items: center;
}
.db-section-head h2 {
  margin: 0;
  font-size: 16px;
  letter-spacing: -0.01em;
}
.db-home > .db-section-head {
  margin-top: 14px;
}
.db-flow {
  display: flex;
  gap: 6px;
  align-items: stretch;
  overflow-x: auto;
}
.db-flow-arrow {
  display: grid;
  flex: none;
  place-items: center;
  color: var(--color-text-faint);
}
.db-flow-step {
  display: flex;
  flex: 1 0 150px;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.db-flow-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
}
.db-stage {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-surface-raised) 72%, transparent);
}
.db-stage header {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 2px 4px 9px;
  margin-bottom: 5px;
  border-bottom: 1px solid var(--color-border);
}
.db-stage header strong {
  flex: 1;
  font-size: 13px;
}
.db-stage header strong::first-letter {
  text-transform: uppercase;
}
.db-stage header b {
  font-size: 18px;
}
.dbt-docs .db-stage > button {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 4px 6px;
  border-radius: 7px;
  color: var(--color-secondary);
  font-size: 12px;
  text-align: left;
}
.dbt-docs .db-stage > button:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
}
.db-stage button > span:not(.ax-kind-mark) {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.db-stage button > i {
  flex: none;
  width: 4px;
  height: 4px;
  margin: 0 5px;
  border-radius: 50%;
  background: var(--color-text-faint);
}
.db-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
}
.db-cards-small {
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
}
.dbt-docs .db-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-surface-raised) 72%, transparent);
  text-align: left;
  transition:
    border-color 120ms,
    transform 120ms;
}
.dbt-docs .db-card:hover {
  border-color: var(--color-accent);
  transform: translateY(-2px);
}
.db-card-top {
  display: flex;
  gap: 11px;
  align-items: center;
  min-width: 0;
}
.db-card-top > span:last-child {
  display: grid;
  min-width: 0;
}
.db-card-top strong {
  overflow: hidden;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.db-card-top small::first-letter,
.db-card-foot b::first-letter {
  text-transform: uppercase;
}
.db-card-logo {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1px solid var(--color-border-strong);
  border-radius: 11px;
  background: var(--color-canvas);
}
.db-card p {
  flex: 1;
  margin: 0;
  color: var(--color-secondary);
  font-size: 12.5px;
  line-height: 1.5;
}
.db-card code {
  overflow: hidden;
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--color-canvas);
  color: var(--color-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.db-card-foot {
  display: flex;
  gap: 8px;
  justify-content: space-between;
  align-items: center;
}
.dbt-docs .db-card-foot b {
  display: inline-block;
}
.db-about {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(240px, 1fr);
  gap: 24px;
  align-items: start;
  margin-top: 14px;
}
.db-about > aside {
  display: grid;
  gap: 12px;
}
.db-about > .db-prose {
  padding: 18px 22px;
  border: 1px solid var(--color-border);
  border-radius: 16px;
}
.db-prose .ax-markdown {
  max-width: 70ch;
  font-size: 13.5px;
  line-height: 1.65;
}
.db-prose .ax-markdown h3 {
  margin: 14px 0 2px;
  font-size: 14px;
}
.dbt-docs .db-ref {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin: 1px 0;
  padding: 0 8px 0 4px;
  border: 1px solid var(--color-border-strong);
  border-radius: 7px;
  background: var(--color-surface-raised);
  font:
    12px / 20px ui-monospace,
    monospace;
  vertical-align: baseline;
}
.dbt-docs .db-ref:hover {
  border-color: var(--color-accent);
  background: var(--color-selected);
}
.db-ref .db-mark {
  margin: 0 2px 0 0;
}
.db-ref .db-brand {
  right: -5px;
  bottom: -4px;
}
.db-box {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  align-content: start;
  padding: 14px 16px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-surface-raised) 72%, transparent);
}
.db-box h3 {
  margin: 0;
  font-size: 13px;
}
.db-box > p {
  display: grid;
  margin: 0;
}
.db-ring {
  display: flex;
  gap: 14px;
  align-items: center;
}
.db-ring > span {
  display: grid;
}
.db-ring circle {
  fill: none;
  stroke: var(--color-control);
  stroke-width: 7;
}
.db-ring circle + circle {
  stroke: var(--color-accent);
  stroke-linecap: round;
}
.db-ring text {
  fill: var(--color-primary);
  font-size: 13px;
  font-weight: 700;
  text-anchor: middle;
}
.db-undocumented {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  padding-top: 10px;
  border-top: 1px solid var(--color-border);
}
.db-undocumented > small {
  margin-bottom: 4px;
  color: var(--color-warning);
}
.dbt-docs .db-undocumented button,
.dbt-docs .db-team {
  display: flex;
  gap: 10px;
  align-items: center;
  min-width: 0;
  padding: 5px 6px;
  border-radius: 8px;
  font-size: 12px;
  text-align: left;
}
.dbt-docs .db-undocumented button:hover,
.dbt-docs .db-team:hover {
  background: var(--color-surface-hover);
}
.db-undocumented button > span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.db-team > span:nth-child(2) {
  display: grid;
  flex: 1;
}

/* Docs: reading */
.db-docs-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.db-docs-bar nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-width: 0;
  font-size: 12.5px;
}
.dbt-docs .db-docs-bar nav button {
  padding: 2px 6px;
  border-radius: 6px;
  color: var(--color-muted);
}
.dbt-docs .db-docs-bar nav button:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
}
.db-docs-bar nav > * + *::before {
  margin-right: 8px;
  color: var(--color-text-faint);
  content: "/";
}
.db-docs-bar nav span {
  padding: 2px 6px;
  overflow-wrap: anywhere;
}
.db-docs {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}
.db-docs[data-rail="true"] {
  grid-template-columns: 240px minmax(0, 1fr) 210px;
}
.db-tree,
.db-rail {
  position: sticky;
  top: 84px;
}
.db-tree {
  min-width: 0;
}
.db-tree .db-search > div[data-dsui-scroll] {
  max-height: calc(100dvh - 190px);
  min-height: 240px;
  overflow-y: auto;
}
.dbt-docs .db-tree-item,
.dbt-docs .db-tree-head,
.dbt-docs .db-tree-folder {
  display: flex;
  gap: 9px;
  align-items: center;
  width: 100%;
  padding: 5px 7px;
  border-radius: 8px;
  color: var(--color-secondary);
  font-size: 12px;
  text-align: left;
}
.dbt-docs .db-tree-head {
  color: var(--color-primary);
  font-size: 12.5px;
  font-weight: 600;
}
.dbt-docs .db-tree-folder {
  gap: 7px;
  color: var(--color-muted);
  font-weight: 600;
}
.db-tree-head small,
.db-tree-folder small {
  margin-left: auto;
  font-weight: 400;
}
.db-tree-head > svg:last-child {
  color: var(--color-text-faint);
}
.db-tree-head .db-mark,
.db-tree-glyph {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 18px;
  height: 18px;
  margin: 0 3px 0 0;
}
.dbt-docs .db-tree-item:hover,
.dbt-docs .db-tree-head:hover,
.dbt-docs .db-tree-folder:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
}
.dbt-docs .db-tree-item[aria-current] {
  background: var(--color-selected);
  color: var(--color-primary);
}
.db-tree-item > span:not(.db-mark) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.db-tree-branch {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  margin-left: 15px;
  padding-left: 8px;
  border-left: 1px solid var(--color-border);
}
.db-article {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 22px;
  align-content: start;
  min-width: 0;
}
.db-article.db-home {
  gap: 16px;
}
.db-doc-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  padding: 18px 20px 0;
  overflow: hidden;
  border: 1px solid
    color-mix(in srgb, var(--color-accent) 25%, var(--color-border));
  border-radius: 18px;
  background:
    radial-gradient(
      480px 200px at 0 0,
      color-mix(in srgb, var(--color-accent) 22%, transparent),
      transparent
    ),
    var(--color-surface);
}
.db-doc-title {
  display: flex;
  gap: 16px;
  align-items: center;
  min-width: 0;
}
.db-doc-title > div {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.db-doc-title h1 {
  margin: 0;
  font-size: 23px;
  letter-spacing: -0.015em;
  overflow-wrap: anywhere;
}
.db-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.db-badges > span {
  padding: 1px 9px;
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
  color: var(--color-secondary);
  font-size: 11px;
}
.db-badges > span[data-tone="good"] {
  border-color: color-mix(
    in srgb,
    var(--color-healthy) 45%,
    var(--color-border)
  );
  color: var(--color-healthy);
}
.dbt-docs .db-relation,
.db-relation {
  display: flex;
  gap: 9px;
  align-items: center;
  justify-self: start;
  max-width: 100%;
  padding: 6px 11px;
  border: 1px solid var(--color-border-strong);
  border-radius: 9px;
  background: var(--color-canvas);
  color: var(--color-secondary);
  text-align: left;
}
.dbt-docs .db-relation:hover {
  border-color: var(--color-accent);
  color: var(--color-primary);
}
.db-relation code {
  min-width: 0;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.db-numbers {
  display: flex;
  flex-wrap: wrap;
  margin: 4px -20px 0;
  border-top: 1px solid var(--color-border);
}
.db-numbers > div:first-child {
  padding-left: 20px;
}
.db-numbers > div {
  flex: 1 0 auto;
  max-width: 100%;
  margin-top: -1px;
  padding: 11px 13px;
  border-top: 1px solid var(--color-border);
}
.db-numbers dt {
  color: var(--color-muted);
  font-size: 10.5px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.db-numbers dd {
  margin: 2px 0 0;
  overflow: hidden;
  font-size: 15px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.db-doc-section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  scroll-margin-top: 90px;
}
.db-doc-section .db-section-head .ax-search {
  width: 190px;
  height: 30px;
}
.db-mini {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 40px minmax(0, 0.9fr) 40px minmax(
      0,
      1fr
    );
  align-items: center;
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background:
    radial-gradient(var(--color-border-strong) 1px, transparent 1px) 0 0 / 18px
    18px,
    var(--color-canvas);
}
.db-mini svg path {
  fill: none;
  stroke: color-mix(in srgb, var(--color-accent) 65%, var(--color-border));
  stroke-width: 1.5;
}
.db-flow-side {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
.db-flow-side > small {
  text-align: center;
}
.dbt-docs .db-flow-side button {
  display: flex;
  gap: 10px;
  align-items: center;
  height: calc(var(--row) - 8px);
  margin: 4px 0;
  padding: 0 10px;
  border: 1px solid var(--color-border-strong);
  border-radius: 10px;
  background: var(--color-surface-raised);
  font-size: 11.5px;
  text-align: left;
}
.dbt-docs .db-flow-side button:hover {
  border-color: var(--color-accent);
}
/* A long model name takes a second line before it is cut. */
.db-flow-side button > span:last-child,
.db-mini-self strong {
  display: -webkit-box;
  overflow: hidden;
  line-height: 14px;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}
.db-mini-self {
  display: flex;
  gap: 11px;
  align-items: center;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--color-accent);
  border-radius: 12px;
  background: var(--color-selected);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-accent) 18%, transparent);
  font-size: 12px;
}
.db-columns {
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--color-surface-raised) 72%, transparent);
  list-style: none;
}
.db-columns li {
  display: grid;
  gap: 4px;
  padding: 10px 14px;
  border-top: 1px solid var(--color-border);
}
.db-columns li:first-child {
  border-top: 0;
}
.db-columns li > div {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  align-items: center;
}
.db-columns p {
  margin: 0;
  color: var(--color-secondary);
  font-size: 12.5px;
}
.db-columns p[data-missing="true"],
.db-listing small[data-missing="true"] {
  color: var(--color-text-faint);
  font-style: italic;
}
.dbt-docs .db-column-title {
  padding: 0;
}
.db-columns code {
  font-size: 12.5px;
  font-weight: 650;
}
.dbt-docs .db-column-title:hover {
  color: var(--color-text-link);
}
.db-datatype {
  --family: var(--color-text-faint);
  padding: 0 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--family) 15%, transparent);
  color: color-mix(in srgb, var(--family) 65%, white);
  font:
    10.5px / 18px ui-monospace,
    monospace;
}
.db-datatype[data-family="text"] {
  --family: var(--color-healthy);
}
.db-datatype[data-family="number"] {
  --family: var(--color-info);
}
.db-datatype[data-family="time"] {
  --family: var(--color-warning);
}
.db-key {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  color: var(--color-warning);
  font-size: 11px;
  font-weight: 650;
}
.db-column-tests {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-left: auto;
}
.dbt-docs .db-column-tests button {
  padding: 0 8px;
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
  color: var(--color-muted);
  font-size: 10.5px;
  line-height: 18px;
}
.dbt-docs .db-column-tests button:hover {
  border-color: var(--color-accent);
  color: var(--color-primary);
}
.db-doc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
  align-items: start;
}
.db-rail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-content: start;
  font-size: 12px;
}
.db-rail nav {
  display: grid;
  justify-items: start;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--color-border);
}
.db-rail h3 {
  margin: 0 0 6px;
  color: var(--color-text-faint);
  font-size: 10px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}
.dbt-docs .db-rail nav button {
  padding: 3px 0;
  color: var(--color-secondary);
  font-size: 12.5px;
}
.dbt-docs .db-rail nav button:hover {
  color: var(--color-text-link);
}
.db-rail dl {
  display: grid;
  gap: 11px;
  margin: 0;
}
.db-rail dt {
  color: var(--color-muted);
  font-size: 11px;
}
.db-rail dd {
  display: grid;
  justify-items: start;
  margin: 1px 0 0;
  overflow-wrap: anywhere;
}
.db-rail dd code {
  font-size: 11.5px;
}
.dbt-docs .db-rail dd button {
  padding: 0;
}
.db-listing-head h1 {
  margin: 0;
  font-size: 22px;
  overflow-wrap: anywhere;
}
.db-listing {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 10px;
}
.dbt-docs .db-listing button {
  display: flex;
  gap: 14px;
  align-items: center;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--color-border);
  border-radius: 13px;
  background: color-mix(in srgb, var(--color-surface-raised) 72%, transparent);
  text-align: left;
}
.dbt-docs .db-listing button:hover {
  border-color: var(--color-accent);
}
.db-listing button > span:nth-child(2) {
  display: grid;
  flex: 1;
  min-width: 0;
}
.db-listing strong,
.db-listing small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.db-missing {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 0;
  color: var(--color-warning);
}
.db-sql-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.db-article > header > .db-mark {
  margin-top: 3px;
}
.db-article > header > .db-article-title {
  flex: 1;
  min-width: 0;
}

/* A mark's logo hangs outside it, so its holders must not clip. */
.dbt-docs .db-tree-item > .db-mark {
  display: inline-grid;
  overflow: visible;
}
@container dsui-page (max-width: 1000px) {
  .db-docs[data-rail="true"] {
    grid-template-columns: 220px minmax(0, 1fr);
  }
  .db-docs[data-rail="true"] .db-rail {
    position: static;
    grid-column: 2;
  }
  .db-rail nav {
    display: none;
  }
  .db-rail dl {
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  }
}
@container dsui-page (max-width: 660px) {
  .db-docs,
  .db-docs[data-rail="true"] {
    grid-template-columns: minmax(0, 1fr);
  }
  .db-docs[data-rail="true"] .db-rail {
    grid-column: 1;
  }
  .db-tree {
    position: static;
  }
  .db-tree .db-search > div[data-dsui-scroll] {
    max-height: 240px;
    min-height: 0;
  }
  .db-about {
    grid-template-columns: minmax(0, 1fr);
  }
  .db-mini {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .db-mini > svg {
    display: none;
  }
}
/* Names in running text sit on lines of their own height. */
.db-prose .ax-markdown li {
  margin: 4px 0;
  line-height: 2;
}
/* Rows are far enough apart for the logos that hang off the marks. */
.db-undocumented button {
  min-height: 32px;
}

/* Without the project's own text, what remains takes the whole width. */
.db-about > aside:only-child {
  grid-column: 1 / -1;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  align-items: start;
}

.db-modal-title {
  display: flex;
  gap: 12px;
  align-items: center;
}
.db-modal-title > div {
  display: grid;
}
.db-include {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 12.5px;
}
.db-include legend {
  margin-bottom: 6px;
  color: var(--color-secondary);
  font-size: 12px;
}
.db-include label {
  display: flex;
  gap: 8px;
  align-items: center;
}
.db-link {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border: 1px solid var(--color-accent-dim);
  border-radius: 9px;
}
.db-link code {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 11.5px;
}
`;
