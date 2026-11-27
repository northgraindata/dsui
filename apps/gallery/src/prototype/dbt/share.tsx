/* Who may read the documentation outside DSUI, and what they get. */
import { Button, Input, Modal, notify, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Art } from "../shared/art";
import { Glyph, type GlyphName } from "../shared/glyphs";
import { Segments } from "../shared/list";
import { stamp } from "../shared/time";
import { generatedAt, projectName } from "./docs-data";
import { copy } from "./parts";

type Access = "dsui" | "password" | "public";

const choices: [Access, GlyphName, string, string][] = [
  [
    "dsui",
    "link",
    "People with access to DSUI",
    "They sign in as they do today.",
  ],
  [
    "password",
    "plug",
    "Anyone with the link and a password",
    "No DSUI account is needed.",
  ],
  ["public", "http", "Anyone with the link", "No sign-in and no password."],
];

export function ShareDocs({
  page,
  onClose,
}: {
  /** The open page's name and address, absent on the project's overview. */
  page?: { name: string; path: string };
  onClose: () => void;
}) {
  const [scope, setScope] = useState<"page" | "all">(page ? "page" : "all");
  const [access, setAccess] = useState<Access>("dsui");
  const [sql, setSql] = useState(false);
  const [stats, setStats] = useState(false);
  const [expires, setExpires] = useState("30");
  const [password, setPassword] = useState("");
  const [link, setLink] = useState("");
  const outside = access !== "dsui";
  const weak = access === "password" && password.length < 8;
  const path = scope === "page" && page ? page.path : "/docs";
  const change = (next: () => void) => {
    next();
    setLink("");
  };
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title="Share documentation"
    >
      <div className="ax-app ax-modal db-modal">
        <div className="db-modal-title">
          <Art name="docs" size={40} />
          <div>
            <strong>
              {scope === "page" && page
                ? page.name
                : `${projectName} documentation`}
            </strong>
            <small>Generated {stamp(generatedAt)}</small>
          </div>
        </div>
        {page ? (
          <Segments
            label="What"
            value={scope}
            onChange={(next) => change(() => setScope(next))}
            options={[
              { value: "page", label: "This page" },
              { value: "all", label: "All documentation" },
            ]}
          />
        ) : null}
        <div
          className="db-access"
          role="radiogroup"
          aria-label="Who can open it"
        >
          {choices.map(([value, icon, title, text]) => (
            // biome-ignore lint/a11y/useSemanticElements: a card as the radio
            <button
              type="button"
              role="radio"
              aria-checked={access === value}
              key={value}
              onClick={() => change(() => setAccess(value))}
            >
              <Glyph name={icon} />
              <span>
                <strong>{title}</strong>
                <small>{text}</small>
              </span>
            </button>
          ))}
        </div>
        {outside ? (
          <>
            {access === "password" ? (
              <div className="ax-field">
                <span>Password, at least 8 characters</span>
                <Input
                  aria-label="Password"
                  type="password"
                  value={password}
                  onChange={(event) =>
                    change(() => setPassword(event.target.value))
                  }
                />
              </div>
            ) : null}
            <fieldset className="db-include">
              <legend>Also include</legend>
              <label>
                <input
                  type="checkbox"
                  checked={sql}
                  onChange={(event) =>
                    change(() => setSql(event.target.checked))
                  }
                />
                SQL, as written and compiled
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={stats}
                  onChange={(event) =>
                    change(() => setStats(event.target.checked))
                  }
                />
                Row counts and table sizes
              </label>
            </fieldset>
            <div className="ax-field">
              <span>Link expires</span>
              <Select
                ariaLabel="Link expires"
                value={expires}
                onValueChange={(next) => change(() => setExpires(next))}
                options={[
                  { value: "7", label: "In 7 days" },
                  { value: "30", label: "In 30 days" },
                  { value: "never", label: "Never" },
                ]}
              />
            </div>
            <p className="db-warning">
              <Glyph name="alert" size={14} />
              <span>
                {access === "public"
                  ? "Anyone who gets this link can read your table, column and owner names. "
                  : ""}
                The link shows the documentation as it is now. Run results and
                errors are never included.
              </span>
            </p>
          </>
        ) : null}
        {link ? (
          <div className="db-link" role="status">
            <code>{link}</code>
            <Button size="small" onClick={() => copy(link, "Link")}>
              <Glyph name="copy" size={13} />
              Copy
            </Button>
          </div>
        ) : null}
        <footer>
          <Button
            variant="ghost"
            onClick={() =>
              notify.success("Downloading static_index.html (prototype)")
            }
          >
            <Glyph name="download" size={13} />
            Download one HTML file
          </Button>
          <span className="ax-grow" />
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            disabled={weak}
            variant={access === "public" ? "danger" : "default"}
            onClick={() => {
              const address = outside
                ? `${location.origin}/shared/docs/k3Vd9xQmT2`
                : `${location.origin}/services/dbt${path}`;
              setLink(address);
              copy(address, "Link");
            }}
          >
            {outside ? "Create link" : "Copy link"}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
