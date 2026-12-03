/** The SDK's share of what the host hands to extension bundles. */
import type { UiKit } from "@northgraindata/dsui-ui/kit";
import {
  PageHeading,
  RecordRows,
  SearchField,
  Toolbar,
} from "./extension-parts";
import { Panel } from "./panel";
import { Segments } from "./segments";
import { TabList } from "./tab-list";

export const extensionKit = {
  PageHeading,
  Panel,
  TabList,
  Segments,
  Toolbar,
  SearchField,
  RecordRows,
} satisfies Partial<UiKit>;
