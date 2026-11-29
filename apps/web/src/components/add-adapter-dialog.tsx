import { highlightCode } from "@northgraindata/dsui-adapter-sdk/components/ui/code-block";
import { Button, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import {
  adapterConfig,
  DOCS_URL,
  type StarterTool,
} from "../features/adapters/starter-tools";

const copy = (text: string) => {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success("Configuration copied"),
    () =>
      notify.error("Could not copy", {
        description: "The browser did not allow it. Select the text instead.",
      }),
  );
};

/** How to load an adapter this instance does not have yet. */
export function AddAdapterDialog({
  tool,
  checking,
  problem,
  onCheck,
  onClose,
}: {
  tool: StarterTool;
  checking: boolean;
  /** Why the last check failed, such as a mistake in the configuration. */
  problem?: string;
  /** Reads the instance's adapters again. */
  onCheck: () => void;
  onClose: () => void;
}) {
  const config = adapterConfig(tool.id);
  // This dialog closes once the adapter loads, so a finished check that
  // leaves it open found nothing.
  const [asked, setAsked] = useState(false);
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={`Add ${tool.name}`}
      description={`This DSUI instance has not loaded the ${tool.name} adapter yet.`}
    >
      <div className="home-add">
        <ol>
          <li>
            <p>
              Add this to <code>dsui.yaml</code>, the file{" "}
              <code>DSUI_CONFIG</code> points to. If it already has{" "}
              <code>adapters:</code>, add only the lines under it.
            </p>
            <div className="home-add-code">
              <pre data-dsui-scroll>{highlightCode(config, "yaml")}</pre>
              <Button
                type="button"
                variant="secondary"
                size="small"
                onClick={() => copy(config)}
              >
                Copy
              </Button>
            </div>
          </li>
          <li>
            <p>
              Save the file, then check again. DSUI reads it without a restart.
              The first check downloads and builds the adapter, so it takes
              longer.
            </p>
          </li>
        </ol>
        {asked && !checking ? (
          <p className="home-add-result" role="alert">
            {problem ? (
              <code>{problem}</code>
            ) : (
              <>
                {tool.name} is still not loaded. DSUI's log says why. If you
                changed the file but DSUI does not see it, as can happen with a
                file mounted into a container, restart DSUI.
              </>
            )}
          </p>
        ) : null}
        <footer>
          <a
            className="home-link"
            href={`${DOCS_URL}/${tool.id}`}
            target="_blank"
            rel="noreferrer"
          >
            {tool.name} documentation
          </a>
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            disabled={checking}
            aria-busy={checking}
            onClick={() => {
              setAsked(true);
              onCheck();
            }}
          >
            {checking ? "Checking…" : "Check again"}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
