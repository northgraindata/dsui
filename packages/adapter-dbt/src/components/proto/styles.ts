/*
 * Generated from the approved prototype's stylesheets for the classes these
 * pages draw. An adapter's browser code ships no stylesheet, so the rules
 * travel as text, all under .dbt-page.
 */
export const protoStyles = `
.dbt-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  min-width: 0;
}
.dbt-page .db-art {
  display: block;
  flex: none;
  border-radius: 22%;
}
.dbt-page .db-logo {
  display: block;
  flex: none;
  object-fit: contain;
}
.dbt-page .db-source {
  display: flex;
  max-height: min(640px, 70dvh);
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: 9px;
  background: var(--color-canvas);
}
.dbt-page .db-source pre {
  flex: 1;
  margin: 0;
  padding: 10px 16px;
  color: var(--color-text-soft);
  font: 12px / 1.75 ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: pre;
}
.dbt-page .db-source .db-source-numbers {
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
.dbt-page {
  color: var(--color-primary);
  font-size: 13px;
}
.dbt-page button {
  font: inherit;
}
:where(.dbt-page button:not([class*="inline-flex"])) {
  border: 0;
  background: transparent;
  color: inherit;
  padding: 0;
  text-align: left;
  cursor: pointer;
}
.dbt-page :where(h1, h2, h3, p) {
  margin: 0;
}
.dbt-page small {
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-page .ax-muted {
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-page .ax-grow {
  flex: 1;
}
.dbt-page .ax-header {
  display: grid;
  gap: 10px;
}
.dbt-page .ax-header-row {
  display: flex;
  gap: 16px;
  align-items: center;
  flex-wrap: wrap;
}
.dbt-page .ax-header-text {
  flex: 1;
  min-width: 240px;
  display: grid;
  gap: 4px;
}
.dbt-page .ax-header h1 {
  font-size: 22px;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.dbt-page .ax-header p {
  color: var(--color-text-subtle);
}
.dbt-page .ax-header-actions {
  display: flex;
  gap: 8px;
}
.dbt-page .ax-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
  margin-top: 3px;
  font-size: 12px;
  color: var(--color-secondary);
}
.dbt-page .ax-crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.dbt-page .ax-crumbs button {
  color: var(--color-muted) !important;
  font-size: 12px;
}
.dbt-page .ax-crumbs span {
  margin-left: 8px;
}
.dbt-page .ax-legend {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
.dbt-page .ax-legend {
  font-size: 11px;
  color: var(--color-muted);
}
.dbt-page .ax-legend .ax-dot {
  margin-left: 8px;
}
.dbt-page .ax-dot {
  display: inline-block;
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--state);
  box-shadow: 0 0 8px var(--state);
}
.dbt-page .ax-split {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
}
.dbt-page .ax-link {
  color: var(--color-text-link);
  font-size: 12px;
}
.dbt-page .ax-row {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  min-height: 46px;
  padding: 8px 16px;
  border-top: 1px solid var(--color-border);
}
.dbt-page button.ax-row:hover {
  background: var(--color-surface-hover);
}
.dbt-page .ax-row:first-child {
  border-top: 0 !important;
}
.dbt-page .ax-row time {
  margin-left: auto;
  color: var(--color-muted);
  font-size: 11.5px;
  white-space: nowrap;
}
.dbt-page .ax-row > svg {
  margin-left: auto;
  color: var(--color-muted);
}
.dbt-page .ax-row code {
  font-size: 12px;
  color: var(--color-text-bright);
}
.dbt-page .ax-row > code {
  min-width: 220px;
}
.dbt-page .ax-row-actions {
  display: inline-flex;
  gap: 2px;
}
.dbt-page .ax-axis {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  color: var(--color-text-faint);
  font-size: 10.5px;
}
.dbt-page small[data-stale="true"] {
  color: var(--color-warning);
}
.dbt-page .ax-log {
  margin: 0;
  padding: 12px 0;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-canvas);
  color: var(--color-text-soft);
  font-size: 11.5px;
  line-height: 1.7;
  overflow: auto;
  white-space: pre;
}
.dbt-page pre.ax-log:not(:has(span)) {
  padding: 12px;
}
.dbt-page .ax-log span {
  display: block;
  padding: 0 12px;
}
.dbt-page .ax-log span[data-error="true"] {
  background: color-mix(in srgb, var(--color-unavailable) 14%, transparent);
  color: var(--color-danger-foreground);
}
.dbt-page .ax-search {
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
.dbt-page .ax-search:focus-within {
  border-color: var(--color-focus);
}
.dbt-page .ax-search input {
  flex: 1;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-primary);
  font: inherit;
}
.dbt-page .ax-empty {
  padding: 24px;
  color: var(--color-muted);
  text-align: center;
}
.dbt-page .ax-stack {
  display: grid;
  gap: 6px;
}
.dbt-page button > svg {
  flex: none;
}
.dbt-page .ax-plot {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px;
  height: 120px;
}
.dbt-page .ax-plot-scale {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: end;
  min-width: 56px;
}
.dbt-page .ax-plot-bars {
  display: flex;
  gap: 3px;
  border-bottom: 1px solid var(--color-border-strong);
}
.dbt-page .ax-plot-bars button {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: flex-end;
  max-width: 28px;
  height: 100%;
  padding: 0;
}
.dbt-page .ax-plot[data-fill="true"] .ax-plot-bars button {
  max-width: none;
}
.dbt-page .ax-plot-bars i {
  display: block;
  border-radius: 3px 3px 0 0;
  background: linear-gradient(
    180deg,
    var(--color-accent),
    color-mix(in srgb, var(--color-accent) 35%, transparent)
  );
}
.dbt-page .ax-plot-bars button:hover i {
  filter: brightness(1.35);
}
.dbt-page .ax-plot-axis {
  margin-left: 66px;
}
.dbt-page .ax-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.dbt-page .ax-toolbar .ax-search {
  width: 260px;
  height: 34px;
}
.dbt-page .ax-table {
  overflow-x: auto;
}
.dbt-page .ax-thead,
.dbt-page .ax-tr {
  display: grid;
  grid-template-columns: var(--columns);
  gap: 14px;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  min-width: var(--min);
  padding: 0 16px;
}
.dbt-page .ax-thead {
  height: 34px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-faint);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.dbt-page .ax-thead button {
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
}
.dbt-page .ax-thead button:hover,
.dbt-page .ax-thead button[aria-pressed="true"] {
  color: var(--color-primary);
}
.dbt-page .ax-tr {
  min-height: 48px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-secondary);
  font-size: 12px;
  cursor: pointer;
}
.dbt-page .ax-tr:hover {
  background: var(--color-surface-hover);
}
.dbt-page .ax-tr-static {
  cursor: default;
}
.dbt-page .ax-tr > * {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-page .ax-tr small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dbt-page .ax-tr strong {
  color: var(--color-primary);
  font-size: 12.5px;
}
.dbt-page .ax-tr code {
  color: var(--color-text-soft);
  font-size: 11.5px;
}
.dbt-page .ax-tr[data-open="true"] {
  background: var(--color-surface-hover);
}
.dbt-page .ax-pager {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 12px 8px 16px;
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-page .ax-empty {
  display: flex;
  gap: 10px;
  justify-content: center;
  align-items: center;
}
.dbt-page .ax-search button {
  display: grid;
  place-items: center;
  color: var(--color-muted);
}
.dbt-page .ax-failures > header {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 11px 16px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--color-unavailable) 14%, transparent),
    transparent 60%
  );
}
.dbt-page .ax-failures h2,
.dbt-page .ax-calm h2 {
  font-size: 13px;
}
.dbt-page .ax-failures > header b {
  padding: 0 7px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--color-unavailable) 24%, transparent);
  color: var(--color-danger-foreground);
  font-size: 11px;
}
.dbt-page .ax-failures article {
  border-top: 1px solid var(--color-border);
}
.dbt-page .ax-failure-line {
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 9px 12px 9px 14px;
}
.dbt-page .ax-failure-main {
  display: flex;
  flex: 1;
  gap: 12px;
  align-items: center;
  min-width: 0;
}
.dbt-page .ax-failure-main > svg {
  color: var(--color-muted);
}
.dbt-page .ax-failure-main > span {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.dbt-page .ax-failure-title {
  display: flex;
  gap: 9px;
  align-items: center;
}
.dbt-page .ax-failure-title strong {
  font-size: 13.5px;
}
.dbt-page .ax-failure-title b {
  padding: 1px 7px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--color-unavailable) 18%, transparent);
  color: var(--color-danger-foreground);
  font-size: 10.5px;
  font-weight: 600;
}
.dbt-page .ax-failure-main code {
  overflow: hidden;
  color: var(--color-danger-foreground);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-page .ax-failure-main small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-page .ax-failure-main em {
  color: var(--color-text-soft);
  font-style: normal;
  font-weight: 600;
}
.dbt-page .ax-failures article > pre.ax-log {
  margin: 0 14px 12px 40px;
  padding: 8px 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dbt-page .ax-failures-also {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 9px 14px;
  border-top: 1px solid var(--color-border);
}
.dbt-page .ax-failures-also > span {
  margin-right: 4px;
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-page .ax-failures-also button {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  padding: 3px 8px 3px 11px;
  border: 1px solid
    color-mix(in srgb, var(--color-unavailable) 35%, var(--color-border));
  border-radius: 999px;
  color: var(--color-secondary);
  font-size: 12px;
}
.dbt-page .ax-failures-also button:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
}
.dbt-page .ax-calm {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  padding: 18px;
  border: 1px solid
    color-mix(in srgb, var(--color-healthy) 35%, var(--color-border));
  border-radius: 14px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--color-healthy) 12%, transparent),
    transparent 65%
  );
}
.dbt-page .ax-calm > div {
  display: grid;
  flex: 1;
  gap: 3px;
  min-width: 240px;
}
.dbt-page .ax-calm h2 {
  font-size: 15px;
}
.dbt-page .ax-calm p {
  color: var(--color-secondary);
}
.dbt-page .ax-calm-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-healthy) 18%, transparent);
  color: var(--color-healthy);
}
.ax-tip {
  position: fixed;
  z-index: 1100;
  display: grid;
  gap: 6px;
  justify-items: start;
  width: max-content;
  max-width: 220px;
  padding: 9px 11px;
  transform: translate(-50%, -100%);
  border: 1px solid var(--color-border-strong);
  border-radius: 9px;
  background: var(--color-surface-raised);
  box-shadow: 0 12px 32px var(--color-shadow-strong);
  color: var(--color-primary);
  font-size: 11.5px;
  pointer-events: none;
}
.ax-tip dl {
  display: grid;
  grid-template-columns: auto auto;
  gap: 2px 12px;
  margin: 0;
}
.ax-tip dt {
  color: var(--color-muted);
}
.ax-tip dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.dbt-page .ax-chip-tag,
.dbt-page .ax-chip-tag {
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
.dbt-page button.ax-chip-tag:hover {
  border-color: var(--color-text-link);
  background: color-mix(in srgb, var(--color-text-link) 20%, transparent);
}
.dbt-page [data-state="muted"] {
  --state: var(--color-unknown);
}
.dbt-page [data-state="scheduled"] {
  --state: #c8a97e;
}
.dbt-page [data-state="queued"] {
  --state: #9fb0cc;
}
.dbt-page [data-state="info"] {
  --state: var(--color-info);
}
.dbt-page [data-state="healthy"] {
  --state: var(--color-healthy);
}
.dbt-page [data-state="restarting"] {
  --state: #8b8cff;
}
.dbt-page [data-state="unavailable"] {
  --state: var(--color-unavailable);
}
.dbt-page [data-state="warning"] {
  --state: var(--color-warning);
}
.dbt-page [data-state="up_for_reschedule"] {
  --state: #3dd6d0;
}
.dbt-page [data-state="upstream_failed"] {
  --state: #ff8a3d;
}
.dbt-page [data-state="skipped"] {
  --state: #f08ad8;
}
.dbt-page [data-state="deferred"] {
  --state: var(--color-syntax-constant);
}
.dbt-page [data-state="awaiting_input"] {
  --state: #fff06a;
}
.dbt-page [data-state="removed"] {
  --state: var(--color-text-faint);
}
.dbt-page .ax-failures {
  border: 1px solid
    color-mix(in srgb, var(--color-unavailable) 45%, var(--color-border));
  border-radius: 14px;
  background: linear-gradient(
    180deg,
    color-mix(
      in srgb,
      var(--color-unavailable) 13%,
      var(--color-surface-raised)
    ),
    var(--color-surface-raised) 150px
  );
  box-shadow: 0 10px 30px var(--color-shadow-soft);
  overflow: hidden;
}
.dbt-page .ax-failures article {
  border-top-color: color-mix(
    in srgb,
    var(--color-unavailable) 18%,
    var(--color-border)
  );
}
.dbt-page .db-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.dbt-page .db-mark {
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
.dbt-page .db-brand {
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
.dbt-page .db-two {
  display: grid;
  gap: 1px;
  min-width: 0;
}
.dbt-page .db-two > * {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-page .db-name {
  display: flex;
  gap: 9px;
  align-items: center;
  min-width: 0;
}
.dbt-page .db-name > span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-page .db-tests {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  color: var(--state);
  font-size: 11.5px;
  white-space: nowrap;
}
.dbt-page .db-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.dbt-page .db-test-chip {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 1px 8px;
  border: 1px solid
    color-mix(in srgb, var(--state) 40%, var(--color-border-strong));
  border-radius: 999px;
  color: var(--color-secondary);
  font-size: 11px;
}
.dbt-page .db-test-chip:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
}
.dbt-page .db-type-chip {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
.dbt-page .db-selection {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  box-sizing: border-box;
  min-height: 36px;
  padding: 0 6px;
  border: 1px solid var(--color-accent-dim);
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-selected) 70%, transparent);
}
.dbt-page .ax-toolbar .ax-search.db-query {
  flex: 1;
  max-width: 560px;
}
.dbt-page .db-query input {
  font-family: ui-monospace, monospace;
  font-size: 12px;
}
.dbt-page .db-catalog-table {
  --columns: 16px 10px minmax(240px, 2fr) 100px 90px 140px minmax(150px, 0.8fr)
    72px;
  --min: 950px;
}
.dbt-page .db-column-table {
  --columns: minmax(150px, 1fr) 130px minmax(180px, 1.4fr) minmax(190px, 1.2fr);
  --min: 700px;
}
.dbt-page .db-column-table .ax-tr > .db-chips {
  white-space: normal;
}
.dbt-page .db-history-table {
  --columns: 10px 160px minmax(120px, 1fr) 100px 150px;
  --min: 620px;
}
.dbt-page .db-error {
  display: grid;
  gap: 8px;
  justify-items: start;
  padding: 12px 16px;
  border: 1px solid
    color-mix(in srgb, var(--color-unavailable) 45%, var(--color-border));
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-unavailable) 8%, transparent);
}
.dbt-page .db-error[data-tone="up_for_retry"] {
  border-color: color-mix(
    in srgb,
    var(--color-warning) 45%,
    var(--color-border)
  );
  background: color-mix(in srgb, var(--color-warning) 8%, transparent);
}
.dbt-page .db-error[data-tone="skipped"] {
  border-color: var(--color-border-strong);
  background: var(--color-surface-raised);
}
.dbt-page .db-error pre {
  justify-self: stretch;
  margin: 0;
  font-size: 11.5px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dbt-page .db-note {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin: 0;
  color: var(--color-warning);
}
.dbt-page .db-note button {
  padding: 0;
}
.dbt-page .db-facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}
.dbt-page .db-facts article {
  display: grid;
  gap: 7px;
  align-content: start;
  justify-items: start;
  padding: 13px 16px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-surface-raised) 72%, transparent);
}
.dbt-page .db-facts p {
  margin: 0;
  color: var(--color-muted);
  font-size: 12px;
}
.dbt-page .db-facts button {
  padding: 0;
}
.dbt-page .db-dl {
  display: grid;
  gap: 7px;
  margin: 0;
  font-size: 12.5px;
}
.dbt-page .db-dl > div {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
  gap: 12px;
}
.dbt-page .db-dl dt {
  color: var(--color-muted);
}
.dbt-page .db-dl dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.dbt-page .db-links {
  display: grid;
  gap: 2px;
  justify-items: start;
}
.dbt-page .db-links button {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  max-width: 100%;
  padding: 3px 6px;
  border-radius: 6px;
  font-size: 12.5px;
  overflow-wrap: anywhere;
  text-align: left;
}
.dbt-page .db-links button:hover {
  background: var(--color-surface-hover);
}
.dbt-page .db-columns-head {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  color: var(--color-muted);
  font-size: 12px;
}
.dbt-page .db-columns-head .ax-search {
  width: 240px;
  height: 34px;
}
.dbt-page .db-column-name {
  justify-self: start;
  padding: 0;
  text-align: left;
}
.dbt-page .db-column-name:hover {
  color: var(--color-text-link);
}
.dbt-page .db-type {
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-page .ax-page:has(> .db-catalog-lineage) {
  max-width: none;
  padding: 14px 18px;
}
.dbt-page .db-catalog-lineage {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: calc(100dvh - 168px);
  min-height: 520px;
}
.dbt-page .ax-page > .db-catalog-lineage .gx {
  flex: 1;
  height: auto;
}
.dbt-page .db-checked {
  margin: 0;
  padding: 8px 16px;
  border-top: 1px solid var(--color-border);
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-page .db-latest {
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 0 0 10px;
}
.dbt-page .db-summary-bar {
  display: flex;
  gap: 1px;
  height: 7px;
  overflow: hidden;
  border-radius: 4px;
}
.dbt-page .db-summary-bar i {
  display: block;
  flex-basis: 0;
  background: var(--state);
}
.dbt-page .db-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 6px;
  margin: 9px 0 0;
}
.dbt-page .db-legend > span {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  margin-right: 8px;
}
.dbt-page .ax-legend.db-legend .ax-dot {
  margin: 0;
}
.dbt-page .db-slow {
  display: grid;
  gap: 4px;
  width: 100%;
  padding: 4px 0;
  text-align: left;
}
.dbt-page .db-slow > span {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}
.dbt-page .db-slow code {
  overflow: hidden;
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-page .db-slow > i {
  height: 5px;
  border-radius: 3px;
  background: linear-gradient(90deg, var(--color-action), var(--color-info));
}
.dbt-page .db-slow:hover code {
  color: var(--color-text-link);
}
.dbt-page .db-active {
  display: flex;
  gap: 8px;
  align-items: center;
  padding-right: 10px;
}
.dbt-page .db-active {
  border-top: 1px solid var(--color-border);
}
.dbt-page .db-active > .ax-row {
  flex: 1;
}
.dbt-page .db-active > .ax-row:first-child {
  margin-top: 0;
  border: 0 !important;
}
.dbt-page .db-threads {
  display: grid;
  gap: 3px;
}
.dbt-page .db-thread {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  height: 24px;
}
.dbt-page .db-thread > span {
  position: relative;
  height: 100%;
  border-radius: 5px;
}
.dbt-page .db-thread:not(.db-thread-axis) > span {
  overflow: hidden;
  background: color-mix(in srgb, var(--color-control) 38%, transparent);
}
.dbt-page .db-thread button {
  position: absolute;
  top: 3px;
  bottom: 3px;
  box-sizing: border-box;
  min-width: 2px;
  padding: 0;
  border-right: 1px solid var(--color-canvas);
  border-radius: 3px;
  background: var(--state);
}
.dbt-page .db-thread button[data-test="true"] {
  top: 8px;
  bottom: 8px;
}
.dbt-page .db-thread button[data-test="true"]:not([data-state="healthy"]) {
  top: 3px;
  bottom: 3px;
}
.dbt-page .db-thread button:hover {
  filter: brightness(1.35);
}
.dbt-page .db-thread button[aria-pressed="true"] {
  z-index: 1;
  outline: 2px solid var(--color-primary);
}
.dbt-page .db-thread-axis {
  height: 16px;
}
.dbt-page .db-thread-axis small {
  position: absolute;
  transform: translateX(-50%);
  font-size: 10px;
}
.dbt-page .db-thread-axis small:first-child {
  transform: none;
}
.dbt-page .db-thread-axis small:last-child {
  transform: translateX(-100%);
}
.dbt-page .db-picked {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 11px 16px;
  border: 1px solid var(--color-accent-dim);
  border-radius: 12px;
  background: var(--color-selected);
}
.dbt-page .db-picked > div {
  display: grid;
  flex: 1;
  min-width: 0;
}
.dbt-page .db-picked code {
  font-size: 11.5px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dbt-page .ax-tr > .db-name {
  overflow: visible;
}
.dbt-page .ax-page:has(> .gx-page) {
  max-width: none;
  padding: 14px 18px;
}
.dbt-page .gx {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 640px;
  min-height: 0;
}
.dbt-page .gx-page .gx {
  height: calc(100dvh - 168px);
  min-height: 460px;
}
.dbt-page .gx-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.dbt-page .gx-bar .gx-query {
  flex: 1 1 320px;
  max-width: 560px;
  height: 36px;
}
.dbt-page .gx-query input {
  font-family: ui-monospace, monospace;
  font-size: 12px;
}
.dbt-page .gx-count {
  color: var(--color-muted);
  font-size: 12px;
}
.dbt-page .gx-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dbt-page .gx-filters button {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  padding: 3px 10px;
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
  color: var(--color-secondary);
  font-size: 12px;
}
.dbt-page .gx-filters button:hover {
  background: var(--color-surface-hover);
}
.dbt-page .gx-filters button[aria-pressed="true"] {
  border-color: var(--color-accent);
  background: var(--color-selected);
  color: var(--color-primary);
}
.dbt-page .gx-body {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  min-height: 0;
}
.dbt-page .gx-body[data-panel="true"] {
  grid-template-columns: minmax(0, 1fr) 300px;
}
.dbt-page .gx-canvas {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background-color: var(--color-canvas);
  background-image: radial-gradient(
    var(--color-border-strong) 1px,
    transparent 1px
  );
  background-position: var(--x) var(--y);
  background-size: calc(22px * var(--zoom)) calc(22px * var(--zoom));
  cursor: grab;
  touch-action: none;
}
.dbt-page .gx-canvas:active {
  cursor: grabbing;
}
.dbt-page .gx-world {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
}
.dbt-page .gx-world > svg {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}
.dbt-page .gx-world path {
  fill: none;
  stroke: var(--color-control-border-strong);
  stroke-width: 1.5;
}
.dbt-page .gx-world path[data-lit="true"] {
  stroke: var(--color-accent);
  stroke-width: 2.25;
}
.dbt-page .gx-world path[data-dim="true"] {
  opacity: 0.16;
}
.dbt-page .gx-group {
  position: absolute;
  box-sizing: border-box;
  border: 1px solid var(--color-border-strong);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-accent) 5%, transparent);
}
.dbt-page .gx-group-name {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin: 9px 12px 0;
  padding: 2px 6px;
  border-radius: 6px;
  color: var(--color-secondary);
  font-size: 12.5px;
  font-weight: 650;
}
.dbt-page button.gx-group-name:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
}
.dbt-page .gx-card,
.dbt-page .gx-world .gx-node {
  position: absolute;
  display: grid;
  align-content: center;
  box-sizing: border-box;
  border: 1px solid var(--color-border-strong);
  border-radius: 12px;
  background: var(--color-surface-raised);
  text-align: left;
  box-shadow: 0 8px 22px rgb(0 0 0 / 28%);
}
.dbt-page .gx-card {
  gap: 5px;
  padding: 9px 12px;
}
.dbt-page .gx-card .gx-node-name strong {
  font-size: 14px;
}
.dbt-page .gx-card > small {
  font-size: 12px;
}
.dbt-page .gx-world .gx-node {
  gap: 4px;
  padding: 7px 11px 7px 14px;
  border-color: color-mix(
    in srgb,
    var(--state) 38%,
    var(--color-border-strong)
  );
  box-shadow:
    inset 3px 0 0 var(--state),
    0 8px 22px rgb(0 0 0 / 28%);
}
.dbt-page .gx-card:hover,
.dbt-page .gx-world .gx-node:hover {
  border-color: var(--color-accent);
}
.dbt-page .gx-world .gx-node[aria-pressed="true"] {
  border-color: var(--color-accent);
  background: var(--color-selected);
  outline: 2px solid var(--color-accent);
}
.dbt-page .gx-world [data-dim="true"] {
  opacity: 0.28;
}
.dbt-page .gx-node-name {
  display: flex;
  gap: 7px;
  align-items: center;
  min-width: 0;
}
.dbt-page .gx-node-name strong {
  flex: 1;
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-page .gx-node-state {
  display: flex;
  gap: 7px;
  align-items: center;
  color: var(--color-secondary);
  font-size: 11px;
  white-space: nowrap;
}
.dbt-page .gx-node-facts {
  display: flex;
  gap: 10px;
  align-items: center;
  height: 14px;
  overflow: hidden;
}
.dbt-page .gx-node-facts .dx-checks {
  font-size: 10.5px;
}
.dbt-page .gx-group-states {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 9px;
  font-size: 12px;
  line-height: 17px;
  white-space: nowrap;
}
.dbt-page .gx-group-states > span {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  color: var(--color-secondary);
}
.dbt-page .gx-zoom,
.dbt-page .gx-picked {
  position: absolute;
  bottom: 12px;
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 4px;
  border: 1px solid var(--color-border-strong);
  border-radius: 11px;
  background: var(--color-surface-raised);
  cursor: default;
}
.dbt-page .gx-zoom {
  right: 12px;
}
.dbt-page .gx-zoom span {
  min-width: 38px;
  color: var(--color-muted);
  font-size: 11px;
  text-align: center;
}
.dbt-page .gx-picked {
  left: 50%;
  gap: 10px;
  padding-left: 12px;
  transform: translateX(-50%);
  white-space: nowrap;
}
.dbt-page .gx-empty {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 8px;
}
.dbt-page .gx-empty p {
  margin: 0;
  color: var(--color-muted);
}
.dbt-page .gx-node-panel {
  display: grid;
  align-content: start;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  overflow-y: auto;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
}
.dbt-page .gx-node-panel header {
  display: flex;
  gap: 8px;
  align-items: start;
}
.dbt-page .gx-node-panel header > div {
  display: grid;
  flex: 1;
  min-width: 0;
}
.dbt-page .gx-node-panel header strong {
  font-size: 14px;
  overflow-wrap: anywhere;
}
.dbt-page .gx-node-panel p {
  margin: 0;
  color: var(--color-secondary);
  font-size: 12px;
}
.dbt-page .gx-node-panel .dx-kinds {
  flex-wrap: wrap;
}
.dbt-page .gx-error-line code {
  display: block;
  padding: 7px 9px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--color-unavailable) 13%, transparent);
  color: var(--color-danger-foreground);
  font-size: 11px;
  overflow-wrap: anywhere;
}
.dbt-page .gx-panel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dbt-page .gx-node-panel dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 5px 12px;
  margin: 0;
  font-size: 12px;
}
.dbt-page .gx-node-panel dt {
  color: var(--color-muted);
}
.dbt-page .gx-node-panel dd {
  display: flex;
  margin: 0;
}
.dbt-page .gx-focus {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  color: var(--color-muted);
  font-size: 11.5px;
}
.dbt-page .gx-focus button {
  padding: 2px 8px;
  border: 1px solid var(--color-border-strong);
  border-radius: 7px;
  color: var(--color-secondary);
  font-size: 11.5px;
}
.dbt-page .gx-focus button:hover {
  background: var(--color-surface-hover);
  color: var(--color-primary);
}
.dbt-page .gx-node-panel section {
  display: grid;
  gap: 1px;
}
.dbt-page .gx-node-panel h3 {
  margin: 0 0 3px;
  font-size: 12px;
}
.dbt-page .gx-node-panel section button {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
  padding: 3px 5px;
  border-radius: 6px;
  font-size: 12px;
  text-align: left;
}
.dbt-page .gx-node-panel section button:hover {
  background: var(--color-surface-hover);
}
.dbt-page .gx-node-panel section button span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@container dsui-page (max-width: 620px) {
.dbt-page .gx-body[data-panel="true"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 0.8fr);
}
}
/* A graph takes the window's height below the header. */
.dbt-page .db-catalog-lineage .gx {
  flex: 1;
  height: auto;
}
`;
