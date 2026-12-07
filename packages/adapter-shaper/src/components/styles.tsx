/*
 * What only Shaper's views need. It travels with the components, because an
 * adapter's browser bundle cannot carry a stylesheet.
 */
const CSS = `
.shx { display: grid; gap: var(--spacing-component); min-width: 0; }
.shx-actions { display: flex; flex-wrap: wrap; gap: var(--spacing-inline); align-items: center; }
.shx-actions kbd { margin-left: 4px; font: inherit; font-size: 10px; opacity: 0.7; }
.shx-frame { position: relative; min-width: 0; }
.shx-frame iframe { display: block; width: 100%; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); }
.shx-frame[aria-busy="true"] iframe { visibility: hidden; }
.shx-frame > p { position: absolute; inset: var(--spacing-section) 0 auto; margin: 0; text-align: center; color: var(--color-muted); font-size: 12.5px; }
.shx-frame[aria-busy="true"] { min-height: 160px; }
.shx-failure { display: grid; gap: var(--spacing-inline); justify-items: start; padding: var(--spacing-card); border: 1px solid color-mix(in srgb, var(--color-unavailable) 40%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--color-unavailable) 8%, transparent); }
.shx-failure h2 { margin: 0; font-size: 13px; }
.shx-failure p { margin: 0; color: var(--color-secondary); font-size: 12.5px; overflow-wrap: anywhere; }
.shx-panel { min-width: 0; overflow: hidden; border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-surface); }
.shx-panel > header { display: flex; flex-wrap: wrap; gap: var(--spacing-inline); align-items: center; justify-content: space-between; min-height: 46px; padding: 0 var(--spacing-compact) 0 var(--spacing-card); border-bottom: 1px solid var(--color-border); }
.shx-panel h2 { margin: 0; font-size: 13px; }
.shx-source .dsui-code-block h3 { display: none; }
.shx-source .dsui-code-block > div { border: 0; border-radius: 0; }
.shx-code { height: var(--shx-code, 340px); }
.shx-code .dsui-sql-editor-wrap, .shx-code .dsui-sql-editor, .shx-code .dsui-highlighted-sql-input { height: 100%; }
.shx-error { margin: 0; padding: var(--spacing-compact) var(--spacing-card); background: color-mix(in srgb, var(--color-unavailable) 10%, transparent); color: var(--color-unavailable); font-size: 12px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.shx-edit { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: var(--spacing-component); align-items: start; }
.shx-edit .shx-code { height: clamp(360px, calc(100dvh - 300px), 640px); }
.shx-preview { display: grid; gap: var(--spacing-inline); min-width: 0; }
.shx-label { display: flex; flex-wrap: wrap; gap: var(--spacing-inline); align-items: center; margin: 0; color: var(--color-text-faint); font-size: 10px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.shx-label b { color: var(--color-warning); font-size: 11.5px; letter-spacing: 0; text-transform: none; }
.shx-idle { margin: 0; padding: var(--spacing-section); border: 1px dashed var(--color-border-strong); border-radius: 12px; color: var(--color-muted); font-size: 12.5px; text-align: center; }
.shx-facts { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr); gap: var(--spacing-compact); }
.shx-facts > div { display: grid; gap: 3px; align-content: start; min-width: 0; padding: var(--spacing-compact) var(--spacing-card); border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); }
.shx-facts > div[data-failed="true"] { border-color: color-mix(in srgb, var(--color-unavailable) 55%, transparent); }
.shx-facts strong { font-size: 15px; }
.shx-facts small { color: var(--color-muted); font-size: 11.5px; }
.shx-facts code { color: var(--color-text-soft); font-size: 11.5px; overflow-wrap: anywhere; }
.shx-notice { display: flex; flex-wrap: wrap; gap: var(--spacing-compact); align-items: center; justify-content: space-between; padding: var(--spacing-compact) var(--spacing-card); border: 1px solid color-mix(in srgb, var(--color-unavailable) 35%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--color-unavailable) 8%, transparent); color: var(--color-secondary); font-size: 12.5px; }
.shx-notice strong { color: var(--color-primary); }
.shx-hint { margin: 0; color: var(--color-muted); font-size: 12px; }
.shx-form { display: grid; gap: var(--spacing-compact); }
.shx-form footer { display: flex; gap: var(--spacing-inline); justify-content: flex-end; }
@container dsui-page (max-width: 1100px) {
  .shx-edit { grid-template-columns: minmax(0, 1fr); }
  .shx-edit .shx-code { height: 340px; }
}
@container dsui-page (max-width: 860px) {
  .shx-facts { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .shx-facts > div:last-child { grid-column: 1 / -1; }
}
`;

export function Styles() {
  return <style>{CSS}</style>;
}
