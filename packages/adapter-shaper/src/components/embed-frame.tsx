import type { ComponentClient } from "@northgraindata/dsui-adapter-sdk";
import { Button } from "@northgraindata/dsui-ui";
import { useEffect, useRef, useState } from "react";
import {
  FRAME_SANDBOX,
  type FrameColors,
  frameDocument,
} from "./frame-document.js";
import { perform } from "./perform.js";

export type Variables = Record<string, unknown>;

/** How long Shaper's script may take before the address is doubted. */
const LOAD_LIMIT_MS = 15_000;
const MIN_HEIGHT = 480;
const MAX_HEIGHT = 20_000;

interface Session {
  baseUrl: string;
  token: string;
}

/** DSUI's own colours, so Shaper draws in them. */
function colors(): FrameColors {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    background: read("--color-background"),
    surface: read("--color-surface"),
    raised: read("--color-surface-raised"),
    border: read("--color-border"),
    text: read("--color-primary"),
    textSecondary: read("--color-secondary"),
    accent: read("--color-accent"),
  };
}

function unreachableReason(baseUrl: string): string {
  if (location.protocol === "https:" && baseUrl.startsWith("http:"))
    return "DSUI is served over HTTPS, so the browser will not load Shaper over HTTP.";
  return "Your browser could not load Shaper from this address. If only DSUI's server can reach it, set “Address in the browser” on the connection. If Shaper limits CORS domains, add null to them.";
}

/** One dashboard, drawn by Shaper's own embed script. */
export function EmbedFrame({
  client,
  dashboardId,
  variables,
  onVariables,
  label,
}: {
  client: ComponentClient;
  dashboardId: string;
  /** Read once, when the frame is made. */
  variables?: Variables;
  onVariables?: (variables: Variables) => void;
  label: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<{
    source: string;
    channel: string;
    baseUrl: string;
  }>();
  const [height, setHeight] = useState(MIN_HEIGHT);
  const [failure, setFailure] = useState<{ title: string; text: string }>();
  const [ready, setReady] = useState(false);
  const first = useRef<string | undefined>(undefined);
  const latest = useRef({ client, variables, onVariables });
  latest.current = { client, variables, onVariables };

  useEffect(() => {
    void attempt;
    let active = true;
    setSession(undefined);
    setFailure(undefined);
    setReady(false);
    perform<Session>(latest.current.client, "embed-dashboard", {
      id: dashboardId,
    }).then(
      ({ baseUrl, token }) => {
        if (!active) return;
        const channel = crypto.randomUUID();
        first.current = token;
        try {
          setSession({
            channel,
            baseUrl,
            source: frameDocument({
              baseUrl,
              dashboardId,
              channel,
              variables: latest.current.variables ?? {},
              colors: colors(),
            }),
          });
        } catch (cause) {
          setFailure({
            title: "The dashboard could not be shown",
            text: cause instanceof Error ? cause.message : String(cause),
          });
        }
      },
      (cause: Error) => {
        if (active)
          setFailure({
            title: "Shaper gave no access to this dashboard",
            text: cause.message,
          });
      },
    );
    return () => {
      active = false;
    };
  }, [dashboardId, attempt]);

  useEffect(() => {
    if (!session) return;
    let loaded = false;
    const unreachable = () =>
      setFailure({
        title: "Shaper cannot be reached from your browser",
        text: `${session.baseUrl} · ${unreachableReason(session.baseUrl)}`,
      });
    const timer = setTimeout(() => {
      if (!loaded) unreachable();
    }, LOAD_LIMIT_MS);
    const listen = (event: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (!target || event.source !== target) return;
      const message = event.data;
      if (message?.channel !== session.channel) return;
      if (message.type === "ready") {
        loaded = true;
        setReady(true);
      } else if (message.type === "unreachable") unreachable();
      else if (message.type === "height" && Number.isFinite(message.height))
        setHeight(
          Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(message.height))),
        );
      else if (message.type === "variables")
        latest.current.onVariables?.(message.variables ?? {});
      else if (message.type === "token") {
        // The frame has no origin to name, so the reply names none.
        const reply = (answer: object) =>
          target.postMessage({ ...answer, channel: session.channel }, "*");
        const cached = first.current;
        first.current = undefined;
        if (cached) reply({ token: cached });
        else
          perform<Session>(latest.current.client, "embed-dashboard", {
            id: dashboardId,
          }).then(
            ({ token }) => reply({ token }),
            (cause: Error) => reply({ error: cause.message }),
          );
      }
    };
    window.addEventListener("message", listen);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", listen);
    };
  }, [session, dashboardId]);

  if (failure)
    return (
      <section className="shx-failure" role="alert">
        <h2>{failure.title}</h2>
        <p>{failure.text}</p>
        <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>
          Try again
        </Button>
      </section>
    );
  return (
    <div className="shx-frame" aria-busy={!ready}>
      {ready ? null : <p role="status">Loading the dashboard…</p>}
      {session ? (
        <iframe
          ref={frame}
          title={label}
          sandbox={FRAME_SANDBOX}
          srcDoc={session.source}
          style={{ height }}
        />
      ) : null}
    </div>
  );
}
