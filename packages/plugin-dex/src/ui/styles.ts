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
.dx-banner{position:relative;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;min-height:130px;padding:22px 24px;overflow:hidden;border:1px solid var(--color-border);border-radius:14px;background:radial-gradient(ellipse 380px 220px at 68% 50%,rgb(47 123 255/38%),transparent 70%),linear-gradient(90deg,var(--color-surface-raised) 0%,#04103a 70%,#020b2b 100%);isolation:isolate}
.dx-banner[data-side="left"]{background:radial-gradient(ellipse 380px 220px at 32% 50%,rgb(47 123 255/38%),transparent 70%),linear-gradient(270deg,var(--color-surface-raised) 0%,#04103a 70%,#020b2b 100%)}
.dx-banner-art{display:flex;flex:none;gap:22px;align-items:center;padding:0 12px}
.dx-banner-art img{display:block;height:56px;width:auto}
.dx-banner-art span{color:rgb(255 255 255/70%);font-size:28px;font-weight:300;line-height:1}
.dx-banner[data-side="left"] .dx-banner-art{order:-1}
.dx-banner>div{flex:1 1 320px;max-width:520px;min-width:0}
.dx-banner h2{margin:0;font-size:15px}
.dx-banner p{margin:4px 0 0;color:var(--color-muted)}
.dx-switch{display:inline-flex;gap:10px;align-items:center;color:#fff;font-weight:500;cursor:pointer}
.dx-switch input{appearance:none;position:relative;width:38px;height:22px;margin:0;border-radius:999px;background:rgb(255 255 255/28%);cursor:pointer;transition:background .15s}
.dx-switch input::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}
.dx-switch input:checked{background:#2f7bff}
.dx-switch input:checked::after{transform:translateX(16px)}
.dx-switch input:focus-visible{outline:2px solid #fff;outline-offset:2px}
.dx-switch input:disabled{opacity:.6;cursor:default}
@media (prefers-reduced-motion:reduce){.dx-switch input,.dx-switch input::after{transition:none}}
.dx-logo{display:block;object-fit:contain}
.dx-notes{display:grid;gap:6px;margin:0;padding-left:18px;color:var(--color-muted)}
.dx-sources{display:grid;gap:8px}
.dx-source{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid var(--color-border);border-radius:10px}
.dx-source[data-usable="false"]{opacity:.75}
.dx-source strong{display:inline-flex;align-items:center;gap:8px;font-weight:500}
.dx-source strong img{border-radius:4px}
.dx-source small{display:block;margin-top:2px;color:var(--color-muted);font-size:11px}
.dx-label{margin:2px 0 0;color:var(--color-muted);font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.dx-source-mark{display:inline-flex;align-items:center;gap:6px;margin-right:6px}
.dx-source-mark img{border-radius:3px;flex-shrink:0}
`;
