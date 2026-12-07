/** What is dbt Doctor's own; pages, panels, rows and controls come from the host. */
export const styles = `
.dd-screen{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--color-primary);font-size:12px;line-height:1.5}
.dd-screen p{margin:0}
.dd-muted{color:var(--color-muted)}
.dd-error{margin:0;padding:10px 14px;border:1px solid color-mix(in srgb,var(--color-unavailable) 45%,var(--color-border));border-radius:8px;color:var(--color-unavailable);overflow-wrap:anywhere}
.dd-empty{padding:20px 16px;color:var(--color-muted);text-align:center}
.dd-state{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
.dd-state::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--dsui-tone)}
.dd-state strong{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.dd-sub{display:block;color:var(--color-muted);overflow-wrap:anywhere}
.dd-spark{display:block;stroke:var(--dsui-tone)}
.dd-hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:28px;align-items:center;padding:22px 26px;border:1px solid var(--color-border);border-radius:14px;background:radial-gradient(ellipse 520px 220px at 12% 50%,color-mix(in srgb,var(--dsui-tone) 16%,transparent),transparent 70%),var(--color-surface-raised)}
@media (max-width:640px){.dd-hero{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center;gap:16px}}
.dd-ring{position:relative;display:grid;place-items:center;width:132px;height:132px}
.dd-ring-track{stroke:color-mix(in srgb,var(--color-primary) 10%,transparent)}
.dd-ring-value{stroke:var(--dsui-tone);transition:stroke-dasharray .6s cubic-bezier(.23,1,.32,1)}
.dd-ring-copy{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:0}
.dd-ring-copy strong{font-size:34px;font-weight:600;line-height:1;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.dd-ring-copy span{margin-top:4px;color:var(--dsui-tone);font-size:11px;font-weight:500}
.dd-hero-copy{display:grid;gap:10px;min-width:0}
.dd-hero-copy h2{margin:0;font-size:18px;font-weight:600;letter-spacing:-.02em}
.dd-delta{display:inline-flex;gap:6px;align-items:center;color:var(--color-muted)}
.dd-delta[data-up="true"]{color:var(--color-healthy)}
.dd-delta[data-up="false"]{color:var(--color-unavailable)}
.dd-bars{display:grid;grid-template-columns:repeat(2,minmax(0,220px));gap:10px 24px;margin-top:4px}
@media (max-width:640px){.dd-bars{grid-template-columns:minmax(0,1fr);width:100%}}
.dd-bar{display:grid;gap:5px;color:var(--color-muted)}
.dd-bar>div{height:5px;border-radius:99px;background:color-mix(in srgb,var(--color-primary) 10%,transparent);overflow:hidden}
.dd-bar i{display:block;height:100%;border-radius:inherit;background:var(--dsui-tone)}
.dd-bar span{display:flex;justify-content:space-between}
.dd-pad{display:grid;gap:12px;padding:14px 16px 16px}
.dd-help{display:grid;gap:6px;padding:14px 16px;border-bottom:1px solid var(--color-border)}
.dd-help p{color:var(--color-muted)}
.dd-help a{color:var(--color-accent,#60a5fa);text-decoration:none}
.dd-help a:hover{text-decoration:underline}
.dd-where{font:11px/1.5 var(--font-mono,monospace);overflow-wrap:anywhere}
.dd-form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.dd-field{display:grid;gap:6px;color:var(--color-muted)}
.dd-form footer{display:flex;justify-content:flex-end;gap:8px}
.dd-sources{display:grid;gap:8px}
.dd-source{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid var(--color-border);border-radius:10px}
.dd-source[data-usable="false"]{opacity:.75}
.dd-source strong{display:block;font-weight:500}
.dd-source small{display:block;margin-top:2px;color:var(--color-muted);font-size:11px}
.dd-label{margin:2px 0 0;color:var(--color-muted);font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.dd-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}
@media (prefers-reduced-motion:reduce){.dd-ring-value{transition:none}}

.dd-source-mark { display: inline-flex; align-items: center; gap: 6px; }
.dd-source-mark img { border-radius: 3px; flex-shrink: 0; }
.dd-source strong { display: inline-flex; align-items: center; gap: 8px; }
.dd-source strong img { border-radius: 4px; }
`;
