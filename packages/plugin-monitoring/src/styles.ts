/** What is the host page's own; pages, panels and tables come from the host. */
export const pageStyles = `
.mon-page{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--color-primary);font-size:12px;line-height:1.5}
.mon-page p{margin:0}
.mon-error{padding:10px 14px;border:1px solid color-mix(in srgb,var(--color-unavailable) 45%,var(--color-border));border-radius:8px;color:var(--color-unavailable)}
.mon-empty{padding:20px 16px;color:var(--color-muted);text-align:center}
.mon-controls{display:flex;flex-wrap:wrap;justify-content:end;gap:8px}
.mon-use{display:flex;align-items:center;gap:10px}
.mon-bar{flex:1;height:6px;overflow:hidden;border-radius:3px;background:var(--color-control)}
.mon-bar i{display:block;height:100%;background:var(--dsui-tone)}
.mon-outcome::before{content:"";display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:var(--dsui-tone)}
`;
