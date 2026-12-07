/* The code behind one service. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Art } from "../shared/art";
import { Glyph } from "../shared/glyphs";
import { stamp } from "../shared/time";
import { Act, go, Header, IconButton, Panel } from "../shared/ui";
import {
  type Connection,
  filesPath,
  LIST,
  providerNames,
  type Service,
} from "./data";
import { ConnectDialog } from "./dialog";
import { Source, State } from "./parts";

function Card({
  service,
  connection,
  onEdit,
}: {
  service: Service;
  connection: Connection;
  onEdit: () => void;
}) {
  return (
    <Panel
      title={
        <span className="cd-title">
          <Source provider={connection.provider} />
          {connection.name}
        </span>
      }
      aside={<State status={connection.status} />}
    >
      <dl className="cd-facts">
        <div>
          <dt>{providerNames[connection.provider]}</dt>
          <dd>{connection.repository}</dd>
        </div>
        {connection.branch ? (
          <div>
            <dt>Branch</dt>
            <dd>{connection.branch}</dd>
          </div>
        ) : null}
        <div>
          <dt>Folder</dt>
          <dd>{connection.folder || "Whole repository"}</dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>
            <code>{connection.version}</code>
          </dd>
        </div>
        <div>
          <dt>Last fetched</dt>
          <dd>{stamp(connection.fetchedAt)}</dd>
        </div>
        <div>
          <dt>Files</dt>
          <dd>{connection.files}</dd>
        </div>
      </dl>
      {connection.error ? <p className="cd-error">{connection.error}</p> : null}
      {connection.instructions ? (
        <p className="cd-instructions">{connection.instructions}</p>
      ) : null}
      <div className="cd-actions">
        <Button
          variant="secondary"
          size="small"
          onClick={() => go(filesPath(service.id, connection.id))}
        >
          <Glyph name="folder" />
          Browse code
        </Button>
        <Act
          icon="retry"
          label="Fetch now"
          title={`Fetch ${connection.name} now?`}
          description="The saved code is replaced with the newest version."
        />
        <IconButton icon="edit" label="Edit connection" onClick={onEdit} />
        <Act
          iconOnly
          icon="trash"
          label="Remove connection"
          title={`Remove ${connection.name}?`}
          description="The connection and its saved code are removed. The repository is not touched."
        />
      </div>
    </Panel>
  );
}

export function ServiceView({ service }: { service: Service }) {
  const [editing, setEditing] = useState<Connection | "new">();
  const connect = (
    <Button onClick={() => setEditing("new")}>
      <Glyph name="plus" />
      Connect code
    </Button>
  );
  return (
    <>
      <Header
        art={<img src={service.icon} alt="" width={52} height={52} />}
        title={service.name}
        crumbs={[["Code repositories", LIST]]}
        subtitle={service.adapter}
        actions={service.connections.length ? connect : undefined}
      />
      {service.connections.length ? (
        service.connections.map((connection) => (
          <Card
            key={connection.id}
            service={service}
            connection={connection}
            onEdit={() => setEditing(connection)}
          />
        ))
      ) : (
        <Panel>
          <div className="cd-none">
            <Art name="artifacts" size={64} />
            <h2>Connect this service to its code</h2>
            <p>
              Choose a repository or local folder to browse the source behind
              this service.
            </p>
            {connect}
          </div>
        </Panel>
      )}
      {editing ? (
        <ConnectDialog
          service={service}
          {...(editing === "new" ? {} : { connection: editing })}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
    </>
  );
}
