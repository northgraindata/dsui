/** What is Dex's own; pages, panels, rows and controls come from the host. */
export const styles = `
.dx-screen{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--color-primary);font-size:12px;line-height:1.5}
.dx-screen p{margin:0}
.dx-state{white-space:nowrap}
.dx-state::before{content:"";display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:var(--dsui-tone)}
.dx-muted{color:var(--color-muted)}
.dx-error{margin:0;padding:10px 14px;border:1px solid color-mix(in srgb,var(--color-unavailable) 45%,var(--color-border));border-radius:8px;color:var(--color-unavailable);overflow-wrap:anywhere}
.dx-empty{padding:20px 16px;color:var(--color-muted);text-align:center}
.dx-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(280px,1fr);gap:16px;align-items:start}
.dx-layout>div{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}
@media (max-width:1040px){.dx-layout{grid-template-columns:minmax(0,1fr)}}
.dx-pad{display:grid;gap:12px;padding:14px 16px 16px}
.dx-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;color:var(--color-muted)}
.dx-meta strong{color:var(--color-primary);font-weight:500}
.dx-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}
.dx-two{display:flex;flex-wrap:wrap;gap:8px}
.dx-form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.dx-field{display:grid;gap:6px;color:var(--color-muted)}
.dx-form footer{display:flex;justify-content:flex-end;gap:8px}
.dx-picker{display:grid;gap:8px;min-width:0;margin:0;padding:0;border:0}
.dx-picker legend{padding:0;margin-bottom:6px;color:var(--color-muted)}
.dx-picker label{display:flex;gap:8px;align-items:flex-start;color:var(--color-primary)}
.dx-picker small{display:block;color:var(--color-muted);font-family:var(--font-mono,monospace);overflow-wrap:anywhere}
.dx-sub{display:block;color:var(--color-muted);overflow-wrap:anywhere}
.dx-details{margin:0;color:var(--color-muted)}
.dx-details summary{cursor:pointer}
.dx-details ul{margin:8px 0 0;padding-left:18px}
.dx-code{overflow:auto;max-height:520px;margin:0;padding:14px;border:1px solid var(--color-border);border-radius:8px;background:var(--color-canvas);font:11px/1.6 var(--font-mono,monospace)}
`;
