import type { UiKit } from "../kit";
import { Button } from "./button";
import { ConfirmDialog } from "./confirm-dialog";
import { Input } from "./input";
import { Menu } from "./menu";
import { Modal } from "./modal";
import { Select } from "./select";
import { notify } from "./toast";
import { Tooltip } from "./tooltip";

/** This package's share of the kit the host hands to extension bundles. */
export const uiKit = {
  Button,
  Input,
  Select,
  Tooltip,
  Menu,
  ConfirmDialog,
  Modal,
  notify,
} satisfies Partial<UiKit>;
