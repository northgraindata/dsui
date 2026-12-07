/* The assistant drawer: what it does, what waits for you, what it found. */
import { Button, notify, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { highlight } from "../shared/source";
import { IconButton } from "../shared/ui";
import {
  action,
  assistantMark,
  logos,
  type Permission,
  permissions,
  rerun,
  type Step,
  scene,
  steps,
} from "./data";

type Verdict = "waiting" | "ran" | "declined" | "failed";

function Code({ text, name }: { text: string; name: string }) {
  return (
    <div className="as-code">
      <header>
        <span>{name.endsWith(".sql") ? "SQL" : "Terminal"}</span>
        <IconButton
          icon="copy"
          label="Copy"
          onClick={() => {
            void navigator.clipboard?.writeText(text);
            notify.success("Copied");
          }}
        />
      </header>
      <pre>
        <code>{highlight(text, name)}</code>
      </pre>
    </div>
  );
}

function StepRow({ step }: { step: Step }) {
  return (
    <details className="as-step">
      <summary>
        <span className="as-dot" data-state="success" />
        <img src={logos[step.service]} alt="" width={16} height={16} />
        <span>{step.title}</span>
        <small>{step.result}</small>
      </summary>
      <pre>{step.detail}</pre>
    </details>
  );
}

function Approval({
  onDecide,
}: {
  onDecide: (verdict: Verdict, always?: boolean) => void;
}) {
  return (
    <section className="as-approval" aria-label="Waiting for your approval">
      <header>
        <img src={logos[action.service]} alt="" width={20} height={20} />
        <div>
          <strong>{action.name}</strong>
          <small>{action.serviceName}</small>
        </div>
        {action.destructive ? (
          <span className="as-risk">Cannot be undone</span>
        ) : null}
      </header>
      <dl>
        {action.params.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Code text={action.sql} name="query.sql" />
      <footer>
        <Button onClick={() => onDecide("ran")}>Allow once</Button>
        <Button variant="secondary" onClick={() => onDecide("ran", true)}>
          Always allow
        </Button>
        <Button variant="ghost" onClick={() => onDecide("declined")}>
          Decline
        </Button>
      </footer>
      <small>
        “Always allow” covers {action.name.toLowerCase()} on{" "}
        {action.serviceName}, for you.
      </small>
    </section>
  );
}

function Outcome({ verdict, how }: { verdict: Verdict; how: string }) {
  const line = {
    ran: {
      state: "success",
      title: `${action.name} on ${action.serviceName}`,
      result: how,
    },
    declined: {
      state: "none",
      title: `${action.name} was declined`,
      result: "Nothing changed",
    },
    failed: {
      state: "failed",
      title: `${action.name} failed`,
      result: "permission denied for table orders",
    },
    waiting: { state: "none", title: action.name, result: "" },
  }[verdict];
  return (
    <div className="as-step as-outcome">
      <div className="as-line">
        <span className="as-dot" data-state={line.state} />
        <img src={logos[action.service]} alt="" width={16} height={16} />
        <span>{line.title}</span>
        <small>{line.result}</small>
      </div>
    </div>
  );
}

function Answer({ verdict }: { verdict: Verdict }) {
  const text = {
    ran: "The duplicate is gone. Run the task again to load the rest of last night's orders:",
    declined:
      "I left the table as it is. If you remove the duplicate yourself, run the task again with:",
    failed:
      "The database refused the delete: this connection may only read. Ask someone with write access to run the statement above, then run the task again:",
    waiting: "",
  }[verdict];
  return (
    <div className="as-answer">
      <p>
        <strong>load_orders</strong> failed because <code>staging.orders</code>{" "}
        holds order <code>48213</code> twice, so the insert broke the primary
        key.
      </p>
      <p>{text}</p>
      <Code text={rerun} name="run.sh" />
      <div className="as-tools">
        <IconButton
          icon="copy"
          label="Copy answer"
          onClick={() => notify.success("Copied")}
        />
        <IconButton
          icon="retry"
          label="Try again"
          onClick={() => notify.success("Asked again")}
        />
      </div>
    </div>
  );
}

function Empty({ onAsk }: { onAsk: () => void }) {
  return (
    <div className="as-empty">
      <img src={assistantMark} alt="" width={48} height={48} />
      <h2>Ask about this run</h2>
      {[
        "Why did this run fail?",
        "What changed since the last success?",
        "What depends on it?",
      ].map((question) => (
        <button type="button" key={question} onClick={onAsk}>
          {question}
          <Glyph name="right" size={13} />
        </button>
      ))}
    </div>
  );
}

export function Panel() {
  const [permission, setPermission] = useState<Permission>("ask");
  const [verdict, setVerdict] = useState<Verdict>(
    scene === "answer" ? "ran" : scene === "failed" ? "failed" : "waiting",
  );
  const [how, setHow] = useState("1 row removed · you allowed it");
  const [asked, setAsked] = useState(scene !== "empty" && scene !== "nomodel");
  const [context, setContext] = useState(true);
  const noModel = scene === "nomodel";
  const free = permission === "full";
  const shown: Verdict = free && verdict === "waiting" ? "ran" : verdict;
  return (
    <aside className="as-panel" aria-label="AI assistant">
      <header className="as-head">
        <img src={assistantMark} alt="" width={28} height={28} />
        <strong>AI assistant</strong>
        <IconButton
          icon="history"
          label="Conversation history"
          onClick={() => undefined}
        />
        <IconButton
          icon="plus"
          label="New chat"
          onClick={() => setAsked(false)}
        />
        <IconButton icon="close" label="Close" onClick={() => undefined} />
      </header>
      <div className="as-body">
        {noModel ? (
          <div className="as-setup">
            <h2>Connect a model</h2>
            <p>
              The assistant needs a model and its key. An administrator adds
              them to the DSUI configuration. The key stays on the server.
            </p>
            <Button variant="secondary" size="small">
              How to add one
            </Button>
          </div>
        ) : asked ? (
          <>
            <p className="as-question">
              Why did nightly_orders fail, and can you fix it?
            </p>
            <div className="as-steps">
              {steps.map((step) => (
                <StepRow key={step.id} step={step} />
              ))}
              {shown === "waiting" ? null : (
                <Outcome
                  verdict={shown}
                  how={free ? "1 row removed · ran without asking" : how}
                />
              )}
            </div>
            {shown === "waiting" ? (
              <Approval
                onDecide={(next, always) => {
                  setVerdict(next);
                  setHow(
                    always
                      ? "1 row removed · always allowed from now"
                      : "1 row removed · you allowed it",
                  );
                }}
              />
            ) : (
              <Answer verdict={shown} />
            )}
          </>
        ) : (
          <Empty
            onAsk={() => {
              setAsked(true);
              setVerdict("waiting");
            }}
          />
        )}
      </div>
      <div className="as-composer" data-free={free}>
        {context && !noModel ? (
          <span className="as-context">
            <img src={logos.airflow} alt="" width={14} height={14} />
            Failed run · nightly_orders
            <button
              type="button"
              aria-label="Remove context"
              onClick={() => setContext(false)}
            >
              <Glyph name="close" size={11} />
            </button>
          </span>
        ) : null}
        <textarea
          aria-label="Message"
          rows={2}
          disabled={noModel}
          placeholder="Ask anything… Use @ to mention a service"
        />
        <div className="as-bar">
          <IconButton
            icon="plus"
            label="Attach files"
            onClick={() => undefined}
          />
          <Select
            ariaLabel="Model"
            variant="ghost"
            size="small"
            value="gpt"
            disabled={noModel}
            onValueChange={() => undefined}
            options={[
              { value: "gpt", label: "Sol 5.5" },
              { value: "claude", label: "Sonnet 5.5" },
            ]}
          />
          <Select
            ariaLabel="Permissions"
            variant="ghost"
            size="small"
            value={permission}
            disabled={noModel}
            onValueChange={(value) => setPermission(value as Permission)}
            options={permissions}
          />
          <Button size="small" disabled={noModel} aria-label="Send">
            <Glyph name="arrow" size={14} />
          </Button>
        </div>
        {free ? (
          <small className="as-warning">
            Full access: changes run without asking.
          </small>
        ) : null}
      </div>
    </aside>
  );
}
