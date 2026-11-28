/* Who can open a dashboard. Shaper has three choices and one link. */
import { Button, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import type { Dashboard, Visibility } from "./data";
import { copy, visibilityNames } from "./parts";

const link = (item: Dashboard) => `https://shaper.acme.dev/view/${item.id}`;

const generate = () => {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(
    crypto.getRandomValues(new Uint32Array(16)),
    (value) => letters[value % letters.length],
  ).join("");
};

export function ShareDialog({
  item,
  current,
  onSave,
  onClose,
}: {
  item: Dashboard;
  current: Visibility;
  onSave: (visibility: Visibility) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState(current);
  const [password, setPassword] = useState("");
  // Shaper stores only a hash, so a new password is the only way to read one.
  const needsPassword =
    choice === "password-protected" && current !== "password-protected";
  const ready =
    (choice !== current || Boolean(password)) &&
    (!needsPassword || password.length >= 8) &&
    (!password || password.length >= 8);
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={`Share ${item.name}`}
    >
      <form
        className="ax-app ax-modal ax-form sx-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          onSave(choice);
          notify.success(
            `${item.name} is now ${choice === "password-protected" ? "protected by a password" : choice} (prototype)`,
          );
          onClose();
        }}
      >
        <div
          className="sx-choices"
          role="radiogroup"
          aria-label="Who can open it"
        >
          {(Object.keys(visibilityNames) as Visibility[]).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="visibility"
                checked={choice === value}
                onChange={() => setChoice(value)}
              />
              <span>
                <strong>{visibilityNames[value][0]}</strong>
                <small>{visibilityNames[value][1]}</small>
              </span>
            </label>
          ))}
        </div>
        {choice === "password-protected" ? (
          <div className="ax-field">
            <span>
              {current === "password-protected"
                ? "New password, or leave empty to keep the current one"
                : "Password, at least 8 characters"}
            </span>
            <div className="sx-password">
              <input
                aria-label="Password"
                value={password}
                autoComplete="off"
                onChange={(event) => setPassword(event.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPassword(generate())}
              >
                Generate
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Copy password"
                disabled={!password}
                onClick={() => copy(password, "Password")}
              >
                <Glyph name="copy" />
              </Button>
            </div>
          </div>
        ) : null}
        {choice === "private" ? null : (
          <div className="sx-link">
            <code>{link(item)}</code>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Copy link"
              onClick={() => copy(link(item), "Link")}
            >
              <Glyph name="copy" />
            </Button>
          </div>
        )}
        <footer>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready}>
            Save
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
