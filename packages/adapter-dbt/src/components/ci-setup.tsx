/* Setting up a push service's uploads, for the CI the project already has. */
import { Button, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { type Approach, approaches, pushScript } from "./ci-scripts.js";

/** The service whose page is open, which the upload address names. */
const serviceId = () =>
  /\/services\/([^/?#]+)/.exec(window.location.pathname)?.[1] ?? "dbt";

const copy = (text: string, what: string) => {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success(`${what} copied`),
    () =>
      notify.error(`Could not copy ${what}`, {
        description: "The browser did not allow it. Select the text instead.",
      }),
  );
};

function Code({ file, text }: { file: string; text: string }) {
  return (
    <div>
      <header>
        <code>{file}</code>
        <Button
          size="small"
          variant="ghost"
          aria-label={`Copy ${file}`}
          onClick={() => copy(text, file)}
        >
          Copy
        </Button>
      </header>
      <pre data-dsui-scroll>{text}</pre>
    </div>
  );
}

export function CiSetup({ onClose }: { onClose: () => void }) {
  const [approach, setApproach] = useState<Approach>("github");
  const chosen = approaches[approach];
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title="Send artifacts from CI"
      closeOnOutsideClick
    >
      <div className="dbtx-ci">
        <div className="dbtx-segments" role="tablist" aria-label="CI system">
          {(Object.keys(approaches) as Approach[]).map((key) => (
            <button
              type="button"
              role="tab"
              aria-selected={key === approach}
              key={key}
              onClick={() => setApproach(key)}
            >
              {approaches[key].label}
            </button>
          ))}
        </div>
        <ol>
          <li>
            Set <code>DSUI_URL</code> to this DSUI's address, and{" "}
            <code>DSUI_PUSH_TOKEN</code> to the service's <code>pushToken</code>
            , kept as a secret.
          </li>
          <li>
            Add the upload script to the repository.
            <Code file="ci/dsui-push.sh" text={pushScript(serviceId())} />
          </li>
          <li>
            Call it from {chosen.label}.
            <Code file={chosen.file} text={chosen.code} />
            <small>{chosen.note}</small>
          </li>
        </ol>
        <p>
          Uploads use only the push token. If a proxy asks for sign-in in front
          of DSUI, let <code>/adapters/v1/</code> through.
        </p>
      </div>
    </Modal>
  );
}
