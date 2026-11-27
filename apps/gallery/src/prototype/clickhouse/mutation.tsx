/* Mutations: statements that go on rewriting data after they have returned. */
import { Button } from "@northgraindata/dsui-ui";
import { Glyph } from "../shared/glyphs";
import { Row, RowControls } from "../shared/row";
import { Source } from "../shared/source";
import { stamp, stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import { mutationPath, tablePath } from "./issues";
import { executionOf } from "./links";
import type { Mutation } from "./ops";
import { Change, Dot, Header, Pill, Tiles } from "./parts";

export const mutationState = (
  item: Mutation,
): [tone: string, label: string] => {
  if (item.failed) return ["failed", "Failing"];
  return item.done ? ["success", "Done"] : ["running", "Running"];
};

export const partsLeft = ({ partsLeft: count }: Mutation) =>
  `${count} ${count === 1 ? "part" : "parts"}`;

export function Kill({
  item,
  iconOnly,
}: {
  item: Mutation;
  iconOnly?: boolean;
}) {
  return (
    <Change
      iconOnly={iconOnly}
      icon="stop"
      label="Kill mutation"
      title={`Kill ${item.id}?`}
      description="ClickHouse stops the mutation. Parts it already rewrote stay changed."
    />
  );
}

export function MutationList({
  items,
  table = true,
}: {
  items: readonly Mutation[];
  /** Whether rows have to say which table they rewrite. */
  table?: boolean;
}) {
  return (
    <div className="ax-table ck-mutations" data-dsui-scroll>
      <div className="ax-thead">
        <span />
        <span>{table ? "Table and command" : "Command"}</span>
        <span>Created</span>
        <span>Parts left</span>
        <span />
      </div>
      {items.map((item) => {
        const [tone, label] = mutationState(item);
        return (
          <Row key={item.id} to={mutationPath(item.id)}>
            <Dot tone={tone} label={label} />
            <span className="ck-two">
              {table ? <strong>{item.table}</strong> : null}
              <code>{item.command}</code>
              {item.failed ? (
                <em title={item.failed.reason}>{item.failed.reason}</em>
              ) : null}
            </span>
            <span>{stamp(item.created)}</span>
            <span>{item.done ? "-" : item.partsLeft}</span>
            <RowControls>
              {item.done ? null : <Kill item={item} iconOnly />}
            </RowControls>
          </Row>
        );
      })}
    </div>
  );
}

export function MutationPage({ item }: { item: Mutation }) {
  const [tone, label] = mutationState(item);
  const query = executionOf(item);
  return (
    <>
      <Header
        art="merges"
        title={`Mutation on ${item.table}`}
        crumbs={[["Operations", "/operations"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>Created {stamp(item.created)}</span>
          </>
        }
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => go(tablePath(item.table))}
            >
              <Glyph name="table" />
              Open table
            </Button>
            {item.done ? null : <Kill item={item} />}
          </>
        }
      />
      {item.failed ? (
        <div className="ck-issue" role="alert">
          <Glyph name="alert" size={16} />
          <div>
            <strong>
              Failed on part {item.failed.part}, {stampSeconds(item.failed.at)}.{" "}
              {partsLeft(item)} left.
            </strong>
            <code>{item.failed.reason}</code>
          </div>
        </div>
      ) : null}
      {item.done || item.failed ? null : (
        <Tiles items={[{ label: "Parts left", value: item.partsLeft }]} />
      )}
      <Panel
        title="Command"
        aside={
          query ? (
            <Button
              variant="secondary"
              size="small"
              onClick={() => go(`/queries/${query.id}`)}
            >
              <Glyph name="external" size={13} />
              Query that started it
            </Button>
          ) : undefined
        }
        flush
      >
        <div className="ck-code">
          <Source
            name="mutation.sql"
            text={`ALTER TABLE ${item.table}\n${item.command}`}
          />
        </div>
      </Panel>
    </>
  );
}
