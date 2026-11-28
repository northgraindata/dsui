/* Who can sign in, and which API keys exist. Only a signed-in user may look. */
import { Button, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { Row, RowControls } from "../shared/row";
import { ago, stamp } from "../shared/time";
import { Act, IconButton, Panel } from "../shared/ui";
import { copy, Field, FormDialog, Header } from "./parts";

/** The connection's own user, which must not be removed from here. */
const SELF = "ada@acme.dev";

const users = [
  { email: SELF, name: "Ada Nowak", added: ago(60 * 24 * 210) },
  { email: "marek@acme.dev", name: "Marek Lis", added: ago(60 * 24 * 160) },
  { email: "priya@acme.dev", name: "Priya Shah", added: ago(60 * 24 * 33) },
];

/** Shaper keeps an invite for as long as the server says; 7 days by default. */
const invites = [
  {
    email: "tom@acme.dev",
    code: "L49JC52GPFTY",
    sent: ago(60 * 26),
    expired: false,
  },
  {
    email: "jan@acme.dev",
    code: "Q7RM3TK9WXAD",
    sent: ago(60 * 24 * 11),
    expired: true,
  },
];

export function Users() {
  const [inviting, setInviting] = useState(false);
  return (
    <>
      <Header
        art="users"
        title="Users"
        subtitle="Everyone who can sign in to Shaper. Each of them can do everything."
        actions={<Button onClick={() => setInviting(true)}>Invite user</Button>}
      />
      <Panel flush>
        <div className="ax-table sx-users" data-dsui-scroll>
          <div className="ax-thead">
            <span>Name</span>
            <span>Email</span>
            <span>Added</span>
            <span />
          </div>
          {users.map((user) => (
            <div className="ax-tr ax-tr-static" key={user.email}>
              <span className="sx-person">
                <span className="ax-avatar">
                  {user.name
                    .split(" ")
                    .map((part) => part[0])
                    .join("")}
                </span>
                <strong>{user.name}</strong>
                {user.email === SELF ? <em>used by DSUI</em> : null}
              </span>
              <span>{user.email}</span>
              <span>{stamp(user.added)}</span>
              <span className="ax-row-actions">
                {user.email === SELF ? null : (
                  <Act
                    iconOnly
                    icon="trash"
                    label="Remove user"
                    title={`Remove ${user.name}?`}
                    description="They can no longer sign in. Dashboards and tasks they made stay."
                  />
                )}
              </span>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Invites" flush>
        <div className="ax-table sx-users" data-dsui-scroll>
          {invites.map((invite) => (
            <Row
              key={invite.email}
              to="/users"
              label={`Invite for ${invite.email}`}
            >
              <span>{invite.email}</span>
              <span>
                <code>{invite.code}</code>
              </span>
              <span data-expired={invite.expired}>
                {invite.expired ? "Expired, sent " : "Sent "}
                {stamp(invite.sent)}
              </span>
              <RowControls>
                {invite.expired ? null : (
                  <IconButton
                    icon="copy"
                    label="Copy invite link"
                    onClick={() =>
                      copy(
                        `https://shaper.acme.dev/signup?code=${invite.code}`,
                        "Invite link",
                      )
                    }
                  />
                )}
                <Act
                  iconOnly
                  icon="trash"
                  label="Delete invite"
                  title={`Delete the invite for ${invite.email}?`}
                  description="Its link stops working."
                />
              </RowControls>
            </Row>
          ))}
        </div>
      </Panel>
      <Panel title="Issued tokens">
        <div className="sx-danger">
          <span>
            <strong>Reset the signing secret</strong>
            <small>
              Every token Shaper has issued stops working, including the ones
              embedded dashboards use. API keys keep working.
            </small>
          </span>
          <Act
            icon="retry"
            label="Reset secret"
            title="Reset the signing secret?"
            description="Embedded dashboards stop loading until they get new tokens."
          />
        </div>
      </Panel>
      {inviting ? (
        <FormDialog
          title="Invite user"
          confirm="Create invite"
          done="Invite created"
          onClose={() => setInviting(false)}
        >
          <Field label="Email" type="email" />
        </FormDialog>
      ) : null}
    </>
  );
}

/** Shaper's permissions, and what DSUI uses each of them for. */
const permissions: [id: string, text: string][] = [
  ["deploy", "List, create, change and delete dashboards and tasks"],
  ["deploy:dry-run", "Check SQL without saving it"],
  ["schema:read", "Browse tables and columns"],
  ["data:query", "Run SQL, preview dashboards and download results"],
  ["jwt", "Show and export dashboards"],
  ["dashboard:read", "Export dashboards"],
  ["data:ingest", "Send rows to Shaper"],
  ["metrics", "Read Shaper's metrics"],
];

const keys = [
  {
    id: "k1",
    name: "DSUI",
    permissions: [
      "deploy",
      "deploy:dry-run",
      "schema:read",
      "data:query",
      "jwt",
      "dashboard:read",
    ],
    created: ago(60 * 24 * 90),
    by: "Ada Nowak",
  },
  {
    id: "k2",
    name: "CI deploy key",
    permissions: ["deploy", "deploy:dry-run"],
    created: ago(60 * 24 * 150),
    by: "Marek Lis",
  },
  {
    id: "k3",
    name: "Event collector",
    permissions: ["data:ingest"],
    created: ago(60 * 24 * 12),
    by: "Priya Shah",
  },
  {
    id: "k4",
    name: "Prometheus",
    permissions: ["metrics"],
    created: ago(60 * 24 * 41),
    by: "Marek Lis",
  },
];

type Key = (typeof keys)[number];

function Permissions({
  chosen,
  onChange,
}: {
  chosen: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <fieldset className="sx-permissions">
      <legend>Permissions</legend>
      {permissions.map(([id, text]) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={chosen.includes(id)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...chosen, id]
                  : chosen.filter((item) => item !== id),
              )
            }
          />
          <span>
            <code>{id}</code>
            <small>{text}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** A new key is readable once: Shaper keeps only a hash of it. */
function NewKey({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [made, setMade] = useState("");
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={made ? `${name} created` : "New API key"}
    >
      <form
        className="ax-app ax-modal ax-form sx-modal"
        onSubmit={(event) => {
          event.preventDefault();
          setMade(`shaperkey.${crypto.randomUUID().replaceAll("-", "")}`);
        }}
      >
        {made ? (
          <>
            <p>Copy the key now. It cannot be shown again.</p>
            <div className="sx-link">
              <code>{made}</code>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Copy key"
                onClick={() => copy(made, "Key")}
              >
                <Glyph name="copy" />
              </Button>
            </div>
            <footer>
              <Button type="button" onClick={onClose}>
                Done
              </Button>
            </footer>
          </>
        ) : (
          <>
            <Field label="Name" onValue={setName} />
            <Permissions chosen={chosen} onChange={setChosen} />
            <footer>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || !chosen.length}>
                Create key
              </Button>
            </footer>
          </>
        )}
      </form>
    </Modal>
  );
}

export function Keys() {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Key>();
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <>
      <Header
        art="keys"
        title="API keys"
        actions={<Button onClick={() => setCreating(true)}>New key</Button>}
      />
      <Panel flush>
        <div className="ax-table sx-keys" data-dsui-scroll>
          <div className="ax-thead">
            <span>Name</span>
            <span>Permissions</span>
            <span>Created</span>
            <span />
          </div>
          {keys.map((key) => (
            <div className="ax-tr ax-tr-static" key={key.id}>
              <span className="sx-two">
                <strong>{key.name}</strong>
              </span>
              <span className="sx-chips">
                {key.permissions.map((permission) => (
                  <span className="ax-chip-tag" key={permission}>
                    {permission}
                  </span>
                ))}
              </span>
              <span className="sx-two">
                <span>{stamp(key.created)}</span>
                <small>{key.by}</small>
              </span>
              <span className="ax-row-actions">
                <IconButton
                  icon="edit"
                  label={`Change permissions of ${key.name}`}
                  onClick={() => {
                    setChosen(key.permissions);
                    setEditing(key);
                  }}
                />
                <Act
                  iconOnly
                  icon="trash"
                  label="Revoke key"
                  title={`Revoke ${key.name}?`}
                  description="Anything using this key stops working at once. This cannot be undone."
                />
              </span>
            </div>
          ))}
        </div>
      </Panel>
      {creating ? <NewKey onClose={() => setCreating(false)} /> : null}
      {editing ? (
        <Modal
          open
          onOpenChange={(open) => (open ? undefined : setEditing(undefined))}
          title={`Permissions of ${editing.name}`}
        >
          <form
            className="ax-app ax-modal ax-form sx-modal"
            onSubmit={(event) => {
              event.preventDefault();
              notify.success("Permissions saved (prototype)");
              setEditing(undefined);
            }}
          >
            <Permissions chosen={chosen} onChange={setChosen} />
            <footer>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditing(undefined)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!chosen.length}>
                Save
              </Button>
            </footer>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
