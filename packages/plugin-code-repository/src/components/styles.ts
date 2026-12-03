/** What is the plugin's own; pages, panels and tables come from the host. */
export const styles = `
.cr-screen{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--color-primary);font-size:12px;line-height:1.5}
.cr-screen p,.cr-form p{margin:0}
.cr-line{display:flex;align-items:center;gap:9px;min-width:0;overflow-wrap:anywhere}
.cr-line img{flex:none;object-fit:contain}
.cr-source{display:inline-flex;flex:none}
.cr-source img{object-fit:contain}
.cr-repos{display:grid;gap:4px}
.cr-muted{color:var(--color-muted)}
.cr-state{white-space:nowrap}
.cr-state::before{content:"";display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:var(--dsui-tone)}
.cr-facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin:0}
.cr-facts dt{color:var(--color-muted);font-size:11px}
.cr-facts dd{margin:3px 0 0;overflow-wrap:anywhere}
.cr-failed{color:var(--color-unavailable)}
.cr-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.cr-none{display:grid;justify-items:center;gap:10px;padding:40px 16px;text-align:center}
.cr-none h2{margin:0;font-size:15px;font-weight:600}
.cr-none p{color:var(--color-muted)}
.cr-error{margin:0;padding:10px 14px;border:1px solid color-mix(in srgb,var(--color-unavailable) 45%,var(--color-border));border-radius:8px;color:var(--color-unavailable);overflow-wrap:anywhere}
.cr-form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;font-size:12px}
.cr-scroll{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;max-height:min(60vh,560px);overflow:auto;padding:2px}
.cr-field{display:grid;gap:6px;min-width:0;color:var(--color-muted)}
.cr-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.cr-form textarea{box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid var(--color-border-strong);border-radius:8px;background:var(--color-surface);color:var(--color-primary);font:inherit;resize:vertical}
.cr-checked{color:var(--color-healthy)}
.cr-form footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}
.cr-form footer .cr-start{margin-right:auto}
`;
