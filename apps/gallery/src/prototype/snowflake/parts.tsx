import { Button, Tooltip } from "@northgraindata/dsui-ui";
import type { ComponentProps } from "react";
import { Glyph } from "../shared/glyphs";
import { Act } from "../shared/ui";
import { READ_ONLY, readOnly } from "./access";

export { ArtHeader as Header } from "../shared/record-parts";

export const queryPath = (id: string) => `/queries/${id}`;
export const objectPath = (key: string, tab?: string) =>
  `/catalog/${key}${tab ? `?tab=${tab}` : ""}`;
export const warehousePath = (name: string) => `/compute/${name}`;
export const taskPath = (key: string) => `/transformation/${key}`;
export const sqlPath = (sql: string) => `/sql?sql=${encodeURIComponent(sql)}`;

/** A change to the account: confirmed first, refused on a read-only connection. */
export function Change(props: ComponentProps<typeof Act>) {
  if (!readOnly) return <Act {...props} />;
  return (
    <Tooltip label={READ_ONLY}>
      <Button
        type="button"
        variant={props.iconOnly ? "ghost" : "secondary"}
        size={props.iconOnly ? "icon" : undefined}
        aria-label={props.label}
        aria-disabled
        onClick={(event) => event.stopPropagation()}
      >
        <Glyph name={props.icon} />
        {props.iconOnly ? null : props.label}
      </Button>
    </Tooltip>
  );
}
