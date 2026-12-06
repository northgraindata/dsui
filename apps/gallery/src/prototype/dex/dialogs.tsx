/* Adding a project: a folder on the DSUI host that Dex can work in. */
import { Button, Input, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";

export function ProjectDialog({ onClose }: { onClose: () => void }) {
  const [path, setPath] = useState("");
  const [name, setName] = useState("");
  const [init, setInit] = useState(false);
  const ready = path.trim().startsWith("/") && name.trim();
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title="Add project"
      description="Dex runs in this folder and only reads the warehouse it connects to."
    >
      <div className="ax-app ax-modal dxp-form">
        <div className="ax-field">
          <span>Folder</span>
          <Input
            aria-label="Folder"
            value={path}
            placeholder="/home/you/work/analytics"
            onChange={(event) => setPath(event.target.value)}
          />
        </div>
        <div className="ax-field">
          <span>Name</span>
          <Input
            aria-label="Name"
            value={name}
            placeholder="Analytics"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <label className="dxp-check">
          <input
            type="checkbox"
            checked={init}
            onChange={(event) => setInit(event.target.checked)}
          />
          <span>
            Set Dex up here
            <small>Needed when the folder has no .dex/config.yml yet.</small>
          </span>
        </label>
        <footer>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!ready}
            onClick={() => {
              notify.success(`${name.trim()} added`);
              onClose();
            }}
          >
            Add project
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
