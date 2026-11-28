/*
 * The blocks that record pages and overviews are made of, so every adapter
 * draws them the same way.
 */
import { Button, Modal, Select } from "@northgraindata/dsui-ui";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { Art, type ArtName } from "./art";
import { Glyph, type GlyphName } from "./glyphs";
import { Choice } from "./list";
import { Bar, copy } from "./records";
import { Row } from "./row";
import { sampleRows } from "./sample";
import { Source } from "./source";
import { go, Header, Panel } from "./ui";
import { ResultGrid } from "./workbench";

export function ArtHeader({
  art,
  ...props
}: Omit<ComponentProps<typeof Header>, "art"> & { art: ArtName }) {
  return <Header {...props} art={<Art name={art} size={52} />} />;
}

/** The first rows of a table or view. */
export function DataPreview({
  columns,
  onOpen,
  cost,
}: {
  columns: readonly { name: string; type: string }[];
  onOpen: () => void;
  /**
   * What reading rows uses up. Where it costs something, nothing is read
   * until the person asks.
   */
  cost?: string;
}) {
  const [asked, setAsked] = useState(!cost);
  const data = useMemo(
    () => ({
      columns: columns.map((column) => column.name),
      types: columns.map((column) => column.type),
      rows: sampleRows(columns, 100),
    }),
    [columns],
  );
  return (
    <Panel
      title="First 100 rows"
      aside={
        <Button variant="secondary" size="small" onClick={onOpen}>
          Open in SQL
        </Button>
      }
      flush
    >
      {asked ? (
        <div className="rx-preview">
          <ResultGrid {...data} />
        </div>
      ) : (
        <div className="rx-views rx-pad">
          <Button variant="secondary" onClick={() => setAsked(true)}>
            <Glyph name="play" size={13} />
            Load rows
          </Button>
          <small>{cost}</small>
        </div>
      )}
    </Panel>
  );
}

/** A setting's name over what it does. */
export function SettingName({
  name,
  description,
}: {
  name: string;
  description: string;
}) {
  return (
    <span className="rx-two">
      <code>{name}</code>
      <small>{description}</small>
    </span>
  );
}

/** A statement with a way to copy it. */
export function CodePanel({
  title,
  what,
  text,
  tall = false,
  children,
}: {
  title: string;
  /** What the copy toast calls it. */
  what: string;
  text: string;
  tall?: boolean;
  /** More actions beside Copy. */
  children?: ReactNode;
}) {
  return (
    <Panel
      title={title}
      aside={
        <span className="rx-buttons">
          <Button variant="ghost" size="small" onClick={() => copy(text, what)}>
            <Glyph name="copy" size={13} />
            Copy
          </Button>
          {children}
        </span>
      }
      flush
    >
      <div className="rx-code" data-tall={tall}>
        <Source name="statement.sql" text={text} />
      </div>
    </Panel>
  );
}

/**
 * Which database a page is about, for tools that answer for one at a time, so
 * there is no "all" to pick.
 */
export function DatabaseSelect({
  databases,
  value,
  onChange,
}: {
  databases: readonly string[];
  value: string;
  onChange: (database: string) => void;
}) {
  return (
    <Select
      ariaLabel="Database"
      value={value}
      onValueChange={onChange}
      options={databases.map((name) => ({
        value: name,
        label: name,
        icon: <Glyph name="sql" size={14} />,
      }))}
    />
  );
}

/** Narrows a catalog to one kind of object. */
export function TypeFilter({
  kinds,
  value,
  onChange,
}: {
  kinds: Readonly<Record<string, readonly [label: string, icon: GlyphName]>>;
  value: string;
  onChange: (kind: string) => void;
}) {
  return (
    <Choice
      all="All types"
      value={value}
      options={[]}
      rich={{
        allIcon: <Glyph name="layers" size={14} />,
        options: Object.entries(kinds).map(([id, [label, icon]]) => ({
          value: id,
          label,
          icon: <Glyph name={icon} size={14} />,
        })),
      }}
      onChange={onChange}
    />
  );
}

export interface Gauge {
  label: string;
  value: ReactNode;
  note?: string;
  /** Of a limit, from 0 to 1, drawn as a bar. */
  share?: number;
  path: string;
}

/** An overview's figures, each leading to where it comes from. */
export function Gauges({ items }: { items: readonly Gauge[] }) {
  return (
    <div className="rx-gauges">
      {items.map((item) => (
        <button type="button" key={item.label} onClick={() => go(item.path)}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          {item.note ? <small>{item.note}</small> : null}
          {item.share === undefined ? null : (
            <Bar
              share={item.share}
              tone={item.share > 0.85 ? "warn" : "accent"}
              label={`${Math.round(item.share * 100)}% used`}
            />
          )}
        </button>
      ))}
    </div>
  );
}

export interface Brief {
  id: string;
  path: string;
  code: string;
  note: ReactNode;
  /** A figure on the right and its share of the largest. */
  figure?: { text: string; share: number };
}

/** A few statements on an overview, with a link to all of them. */
export function BriefList({
  title,
  all,
  items,
}: {
  title: string;
  all: { label: string; path: string };
  items: readonly Brief[];
}) {
  return (
    <Panel
      title={title}
      aside={
        <button type="button" className="ax-link" onClick={() => go(all.path)}>
          {all.label}
        </button>
      }
      flush
    >
      <div className="ax-table rx-brief" data-dsui-scroll>
        {items.map((item) => (
          <Row key={item.id} to={item.path}>
            <span className="rx-two">
              <code>{item.code}</code>
              <small>{item.note}</small>
            </span>
            {item.figure ? (
              <span className="rx-two rx-right">
                <strong>{item.figure.text}</strong>
                <Bar share={item.figure.share} label="Share of the largest" />
              </span>
            ) : null}
          </Row>
        ))}
      </div>
    </Panel>
  );
}

/** A short form in a modal, with its buttons at the end. */
export function FormDialog({
  title,
  description,
  confirm,
  ready,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  confirm: string;
  ready: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={title}
      description={description}
    >
      <form
        className="ax-app ax-modal ax-form rx-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          onSubmit();
          onClose();
        }}
      >
        {children}
        <footer>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready}>
            {confirm}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
