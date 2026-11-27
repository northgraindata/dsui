/* Setting up a push service's uploads, for the CI the project already has. */
import { Button, Modal } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { KindMark } from "../shared/kind";
import { Source } from "../shared/source";
import { type Approach, approaches, pushScript } from "./ci-setup";
import { copy } from "./parts";

const SERVICE = "dbt";

function Code({ file, text }: { file: string; text: string }) {
  return (
    <div className="db-ci-code">
      <header>
        <code>{file}</code>
        <Button
          size="small"
          variant="ghost"
          aria-label={`Copy ${file}`}
          onClick={() => copy(text, file)}
        >
          <Glyph name="copy" size={13} />
          Copy
        </Button>
      </header>
      <Source name={file} text={text} />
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
      <div className="ax-app ax-modal db-modal db-ci">
        <div className="db-ci-tabs" role="tablist" aria-label="CI system">
          {(Object.keys(approaches) as Approach[]).map((key) => (
            <button
              type="button"
              role="tab"
              aria-selected={key === approach}
              key={key}
              onClick={() => setApproach(key)}
            >
              <KindMark kind={approaches[key].kind} size={18} />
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
            <Code file="ci/dsui-push.sh" text={pushScript(SERVICE)} />
          </li>
          <li>
            Call it from {chosen.label}.
            <Code file={chosen.file} text={chosen.code} />
            <small>{chosen.note}</small>
          </li>
        </ol>
        <p className="ax-muted">
          Uploads use only the push token. If a proxy asks for sign-in in front
          of DSUI, let <code>/adapters/v1/</code> through.
        </p>
      </div>
    </Modal>
  );
}
