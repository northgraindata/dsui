/*
 * What only dbt's own views need. It travels with the components, because an
 * adapter's browser bundle cannot carry a stylesheet.
 */
const CSS = `
.dbtx-controls { display: flex; flex-wrap: wrap; gap: 8px; }
.dbtx-controls button { max-width: 100%; min-width: 0; line-height: 1.3; overflow-wrap: anywhere; }
.dbtx-form { display: grid; gap: var(--spacing-compact); }
.dbtx-form footer { display: flex; gap: var(--spacing-inline); justify-content: flex-end; }
.dbtx-field { display: grid; gap: 6px; font-size: 12px; color: var(--color-secondary); }
.dbtx-plan { min-height: 18px; color: var(--color-muted); font-size: 12px; }
.dbtx-plan[data-problem="true"] { color: var(--color-warning); }
.dbtx-check { display: flex; gap: 8px; align-items: center; color: var(--color-secondary); font-size: 12px; }
.dbtx-warning { margin: 0; color: var(--color-warning); font-size: 12px; }
.dbtx-command { padding: 10px 12px; overflow-wrap: anywhere; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-canvas); color: var(--color-primary); font-family: var(--font-mono); font-size: 11.5px; }
.dbtx-ci { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: var(--spacing-compact); max-height: 70vh; overflow: auto; font-size: 12.5px; color: var(--color-secondary); }
.dbtx-ci ol { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: var(--spacing-compact); margin: 0; padding-left: 18px; list-style: decimal; }
.dbtx-ci header { display: flex; justify-content: space-between; align-items: center; margin-top: var(--spacing-inline); }
.dbtx-ci pre { margin: 4px 0 0; padding: 12px; overflow: auto; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-canvas); color: var(--color-primary); font: 11.5px / 1.65 var(--font-mono); }
.dbtx-threads { min-width: 0; overflow: auto; border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-surface); padding: var(--spacing-card); }
.dbtx-lanes { display: grid; gap: 4px; min-width: 640px; }
.dbtx-lane { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: var(--spacing-inline); align-items: center; color: var(--color-muted); font-size: 11px; }
.dbtx-lane > div { position: relative; height: 24px; border-radius: 6px; background: var(--color-inset); }
.dbtx-lane button { position: absolute; top: 2px; bottom: 2px; min-width: 3px; overflow: hidden; padding: 0 4px; border: 0; border-radius: 4px; background: var(--color-border-strong); color: var(--color-canvas); font: 10.5px var(--font-mono); text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.dbtx-lane button[data-tone="healthy"] { background: var(--color-healthy); }
.dbtx-lane button[data-tone="unavailable"] { background: var(--color-unavailable); }
.dbtx-lane button[data-tone="warning"] { background: var(--color-warning); }
.dbtx-axis { display: flex; justify-content: space-between; margin-left: 80px; color: var(--color-text-faint); font-size: 10.5px; }
.dbtx-empty { margin: 0; color: var(--color-muted); font-size: 12.5px; }
`;

export function Styles() {
  return <style>{CSS}</style>;
}
