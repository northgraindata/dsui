/* One lane for each thread, as dbt filled them. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { Panel } from "@northgraindata/dsui-adapter-sdk/components/ui/panel";
import { clockDuration } from "@northgraindata/dsui-adapter-sdk/components/ui/record-format";
import { StatusDot } from "@northgraindata/dsui-adapter-sdk/components/ui/status-pill";
import { useData } from "@northgraindata/dsui-adapter-sdk/components/ui/use-data";
import { Button } from "@northgraindata/dsui-ui";
import { useMemo, useState } from "react";
import type { runTimeline } from "../views/details";
import { protoStyles } from "./proto/styles";
import { useTip } from "./proto/ui";

type Timeline = ReturnType<typeof runTimeline>;

const hms = (seconds: number) => clockDuration(seconds * 1000);

function Threads({ data, go }: { data: Timeline; go: (path: string) => void }) {
  const tip = useTip();
  const [picked, setPicked] = useState("");
  const nodes = data.nodes.filter((item) => item.seconds > 0);
  const total = Math.max(
    0.001,
    ...nodes.map((item) => item.from + item.seconds),
  );
  const threads = Math.max(data.threads, ...nodes.map((item) => item.thread));
  const busy =
    nodes.reduce((sum, item) => sum + item.seconds, 0) /
    (total * Math.max(1, threads));
  const percent = (value: number) => `${(value / total) * 100}%`;
  const detail = nodes.find((item) => item.node === picked);
  return (
    <>
      <Panel
        title={threads === 1 ? "1 thread" : `${threads} threads`}
        aside={
          <small>
            Threads were working {Math.round(busy * 100)}% of the time. Select a
            bar for details.
          </small>
        }
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: only hides the tooltip */}
        <div className="db-threads" onMouseLeave={tip.hide}>
          <div className="db-thread db-thread-axis" aria-hidden="true">
            <span />
            <span>
              {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
                <small key={tick} style={{ left: `${tick * 100}%` }}>
                  {total < 60
                    ? `${(total * tick).toFixed(1)}s`
                    : hms(total * tick)}
                </small>
              ))}
            </span>
          </div>
          {Array.from({ length: threads }, (_, at) => at + 1).map((thread) => (
            <div className="db-thread" key={thread}>
              <small>Thread {thread}</small>
              <span>
                {nodes
                  .filter((item) => item.thread === thread)
                  .map((item) => (
                    <button
                      type="button"
                      key={item.node}
                      data-state={item.tone}
                      data-test={item.isTest}
                      aria-pressed={picked === item.node}
                      aria-label={`${item.name}, ${item.status}, ${item.seconds.toFixed(1)} seconds`}
                      style={{
                        left: percent(item.from),
                        width: percent(item.seconds),
                      }}
                      onClick={() =>
                        setPicked(picked === item.node ? "" : item.node)
                      }
                      onMouseEnter={(event) =>
                        tip.show(
                          event,
                          <>
                            <strong>{item.name}</strong>
                            <span>
                              {item.isTest ? "Test · " : ""}
                              {item.status} · {item.seconds.toFixed(1)}s
                            </span>
                            <span>Started at {hms(item.from)}</span>
                          </>,
                        )
                      }
                    />
                  ))}
              </span>
            </div>
          ))}
        </div>
        {tip.node}
      </Panel>
      {detail ? (
        <section className="db-picked">
          <StatusDot tone={detail.tone} label={detail.status} />
          <div>
            <strong>{detail.name}</strong>
            <small>
              {detail.status} · {detail.seconds.toFixed(1)}s on thread{" "}
              {detail.thread} · started at {hms(detail.from)}
            </small>
            {detail.message ? <code>{detail.message}</code> : null}
          </div>
          {detail.path ? (
            <Button
              size="small"
              variant="secondary"
              onClick={() => go(detail.path)}
            >
              Open
            </Button>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

export default function RunTimeline({ client, node }: ComponentProps) {
  const runId =
    node.kind === "custom"
      ? ((node.props.props as { runId?: string } | undefined)?.runId ?? "")
      : "";
  const source = useMemo(
    () => ({
      kind: "resource-binding" as const,
      resourceId: "run-timeline",
      input: { id: runId },
    }),
    [runId],
  );
  const { data, error } = useData<Timeline>(client, source);
  return (
    <div className="dbt-page">
      <style>{protoStyles}</style>
      {error ? (
        <p className="ax-empty" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p className="ax-empty" role="status">
          Reading the timeline…
        </p>
      ) : data.nodes.length ? (
        <Threads data={data} go={(path) => client.navigate(path)} />
      ) : (
        <p className="ax-empty">No node ran, or the results are not kept.</p>
      )}
    </div>
  );
}
