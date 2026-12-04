/*
 * Sharing the documentation: a link for people who already use DSUI, and one
 * HTML file for everyone else.
 */
import { copyText } from "@northgraindata/dsui-adapter-sdk/components/ui/clipboard";
import { saveFile } from "@northgraindata/dsui-adapter-sdk/components/ui/files";
import { Button, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { art } from "../../art";
import { useDocs } from "./kit";
import { Glyph } from "./marks";
import { docsPath } from "./project";
import { docsStyles } from "./styles";
import { stamp } from "./time";

export type ExportDocs = (input: {
  only?: string;
  sql: boolean;
  statistics: boolean;
}) => Promise<unknown>;

export function ShareDocs({
  page,
  service,
  onClose,
}: {
  /** The open page, absent on the project's overview. */
  page?: { name: string; id: string; item?: string };
  service: string;
  onClose: () => void;
}) {
  const { index, exportDocs } = useDocs();
  const [scope, setScope] = useState<"page" | "all">(page ? "page" : "all");
  const [sql, setSql] = useState(false);
  const [statistics, setStatistics] = useState(false);
  const [busy, setBusy] = useState(false);
  const one = scope === "page" && page;
  // Only a resource's own page can be exported by itself.
  const only = one ? page.item : undefined;
  const link = `${location.origin}${service}${one ? docsPath(page.id) : "/docs"}`;
  const download = async () => {
    setBusy(true);
    try {
      saveFile(await exportDocs({ only, sql, statistics }));
    } catch (cause) {
      notify.error("Export failed", {
        description: cause instanceof Error ? cause.message : undefined,
      });
    }
    setBusy(false);
  };
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title="Share documentation"
    >
      <style>{docsStyles}</style>
      <div className="dbt-docs db-modal">
        <div className="db-modal-title">
          <img
            className="db-art"
            src={art.docs}
            alt=""
            width={40}
            height={40}
          />
          <div>
            <strong>
              {one ? page.name : `${index.projectName} documentation`}
            </strong>
            <small>Generated {stamp(index.generatedAt)}</small>
          </div>
        </div>
        {page ? (
          <fieldset className="db-scope">
            <legend>What</legend>
            {(["page", "all"] as const).map((value) => (
              <Button
                key={value}
                size="small"
                variant={scope === value ? "secondary" : "ghost"}
                aria-pressed={scope === value}
                onClick={() => setScope(value)}
              >
                {value === "page" ? "This page" : "All documentation"}
              </Button>
            ))}
          </fieldset>
        ) : null}
        <section>
          <h3>Link for people with access to DSUI</h3>
          <p>They sign in as they do today.</p>
          <div className="db-link">
            <code>{link}</code>
            <Button size="small" onClick={() => copyText(link, "Link")}>
              <Glyph name="copy" size={13} />
              Copy
            </Button>
          </div>
        </section>
        <section>
          <h3>One HTML file</h3>
          <p>
            It opens without DSUI, as the documentation is now. Run results and
            errors are never included, but table, column and owner names are.
          </p>
          {one && !only ? (
            <p>
              This page has no file of its own, so the file holds everything.
            </p>
          ) : null}
          <fieldset className="db-include">
            <legend>Also include</legend>
            <label>
              <input
                type="checkbox"
                checked={sql}
                onChange={(event) => setSql(event.target.checked)}
              />
              SQL, as written and compiled
            </label>
            <label>
              <input
                type="checkbox"
                checked={statistics}
                onChange={(event) => setStatistics(event.target.checked)}
              />
              Row counts and table sizes
            </label>
          </fieldset>
        </section>
        <footer>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button disabled={busy} aria-busy={busy} onClick={download}>
            <Glyph name="download" size={13} />
            Download
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
