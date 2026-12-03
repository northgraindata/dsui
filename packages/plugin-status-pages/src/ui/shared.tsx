import type { ComponentStatusView } from "../contract";
// biome-ignore lint/correctness/noUnusedImports: Injected React is the classic JSX factory.
import { React } from "../react";

export const statusNames: Record<ComponentStatusView, string> = {
  operational: "Operational",
  maintenance: "Under maintenance",
  degraded: "Degraded performance",
  "partial-outage": "Partial outage",
  "major-outage": "Major outage",
  unknown: "No data yet",
};

export const tones: Record<ComponentStatusView, string> = {
  operational: "healthy",
  maintenance: "running",
  degraded: "warning",
  "partial-outage": "unavailable",
  "major-outage": "unavailable",
  unknown: "muted",
};

export function State({ status }: { status: ComponentStatusView }) {
  return (
    <span className="stp-state" data-tone={tones[status]}>
      {statusNames[status]}
    </span>
  );
}

/** "Today 13:05", "Yesterday 09:10" or "Nov 3 09:10". */
export function stamp(time: number, now = Date.now()) {
  const clock = new Date(time).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const day = (value: number) => new Date(value).toDateString();
  if (day(time) === day(now)) return `Today ${clock}`;
  if (day(time) === day(now - 86_400_000)) return `Yesterday ${clock}`;
  return `${new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${clock}`;
}

export const pageStyles = `
.stp-page{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--color-primary);font-size:12px;line-height:1.5}
.stp-page p,.stp-form p{margin:0}
.stp-state{white-space:nowrap}
.stp-state::before{content:"";display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:var(--dsui-tone)}
.stp-error{margin:0;padding:10px 14px;border:1px solid color-mix(in srgb,var(--color-unavailable) 45%,var(--color-border));border-radius:8px;color:var(--color-unavailable);overflow-wrap:anywhere}
.stp-none{display:grid;justify-items:center;gap:10px;padding:40px 16px;text-align:center}
.stp-none h2{margin:0;font-size:15px;font-weight:600}
.stp-none p,.stp-empty,.stp-quiet{color:var(--color-muted)}
.stp-empty{padding:16px}
.stp-notice{--notice:var(--color-warning);border:1px solid color-mix(in srgb,var(--notice) 45%,transparent);border-radius:14px;background:color-mix(in srgb,var(--notice) 8%,var(--color-surface-raised))}
.stp-notice[data-impact=partial-outage],.stp-notice[data-impact=major-outage]{--notice:var(--color-unavailable)}
.stp-notice[data-impact=maintenance]{--notice:var(--color-info)}
.stp-notice header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:14px 16px;border-bottom:1px solid var(--color-border)}
.stp-notice header>div{flex:1;min-width:220px}
.stp-notice h2{margin:0;font-size:14px;font-weight:600}
.stp-notice small{color:var(--color-muted)}
.stp-notice ol{margin:0;padding:6px 16px 10px;list-style:none}
.stp-notice li{display:grid;grid-template-columns:110px minmax(0,1fr) auto;gap:14px;padding:8px 0}
@media (max-width:700px){.stp-notice li{grid-template-columns:minmax(0,1fr);gap:3px}}
.stp-form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;font-size:12px}
.stp-scroll{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;max-height:min(60vh,560px);overflow:auto;padding:2px}
.stp-form footer{display:flex;justify-content:flex-end;gap:8px}
.stp-form footer .stp-remove{margin-right:auto}
.stp-field{display:grid;gap:6px;color:var(--color-muted)}
.stp-form textarea{box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid var(--color-border-strong);border-radius:8px;background:var(--color-surface);color:var(--color-primary);font:inherit;resize:vertical}
.stp-set{display:grid;gap:8px;min-width:0;margin:0;padding:0;border:0}
.stp-set legend{margin-bottom:8px;color:var(--color-muted)}
.stp-affected{max-height:220px;overflow:auto;border:1px solid var(--color-border);border-radius:10px}
.stp-affected label{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 12px;border-top:1px solid var(--color-border);cursor:pointer}
.stp-affected label:first-child{border-top:0}
.stp-affected label:has(input:checked){background:color-mix(in srgb,var(--color-accent) 12%,transparent)}
.stp-logos{display:flex;gap:4px;align-items:center;justify-content:end}
.stp-logos img,.stp-chip img{object-fit:contain}
.stp-logos em{color:var(--color-muted);font-size:11px;font-style:normal}
.stp-component{display:grid;gap:8px;padding:12px;border:1px solid var(--color-border);border-radius:10px}
.stp-component header{display:flex;gap:4px;align-items:center}
.stp-component header>:first-child{flex:1;min-width:0}
.stp-services{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.stp-chip{display:inline-flex;gap:6px;align-items:center;padding:4px 6px 4px 8px;border:1px solid var(--color-border-strong);border-radius:8px}
.stp-chip button{display:inline-flex;padding:0 3px;border:0;background:none;color:var(--color-muted);cursor:pointer}
.stp-add{justify-self:start}
`;
