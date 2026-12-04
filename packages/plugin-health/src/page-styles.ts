/** What is health's own; pages, panels and tables come from the host. */
export const pageStyles = `
.hl-page{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--color-primary);font-size:12px;line-height:1.5}
.hl-page p{margin:0}
.hl-state{white-space:nowrap}
.hl-state::before{content:"";display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:var(--dsui-tone)}
.hl-error{margin:0;padding:10px 14px;border:1px solid color-mix(in srgb,var(--color-unavailable) 45%,var(--color-border));border-radius:8px;color:var(--color-unavailable);overflow-wrap:anywhere}
.hl-empty{padding:20px 16px;color:var(--color-muted);text-align:center}
.hl-objective{display:grid;gap:8px;padding:14px 16px 16px}
.hl-objective strong{font-size:22px}
.hl-objective span,.hl-objective small{color:var(--color-muted)}
.hl-budget{height:6px;overflow:hidden;border-radius:3px;background:var(--color-control)}
.hl-budget i{display:block;height:100%;background:var(--color-healthy)}
.hl-budget i[data-tone=warning]{background:var(--color-warning)}
.hl-budget i[data-tone=unavailable]{background:var(--color-unavailable)}
.hl-form{display:grid;gap:14px;font-size:12px}
.hl-form>div{display:grid;gap:6px;color:var(--color-muted)}
.hl-form footer{display:flex;justify-content:flex-end;gap:8px}
`;
