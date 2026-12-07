/* Adding a project: a folder on the DSUI host that Dex can work in. */
import { Button, Input, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";

export function ProjectDialog({ onClose }: { onClose: () => void }) {
  const [path, setPath] = useState("");
  const [name, setName] = useState("");
  const ready = path.trim().startsWith("/") && name.trim();
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title="Add project"
      description="Dex must already be set up in the folder, and Dex only reads the warehouse it connects to."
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
