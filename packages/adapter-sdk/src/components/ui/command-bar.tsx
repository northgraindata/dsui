import { Button } from "@northgraindata/dsui-ui";
import type { CommandBarProps } from "../primitives/command-bar";
import { type ComponentProps, componentProps } from "../runtime";
import { copyText } from "./clipboard";
import { WorkbenchIcon } from "./icons";
import { SplitBar } from "./split-bar";

export default function CommandBar({ node, context }: ComponentProps) {
  const props = componentProps<CommandBarProps>(node);
  if (!props) return null;
  const command =
    typeof props.command === "string"
      ? props.command
      : String(context?.[props.command.field] ?? "");
  const outcome = props.outcome ? context?.[props.outcome.field] : undefined;
  if (!command) return null;
  return (
    <div className="dsui-command-bar">
      <code>{command}</code>
      <Button
        type="button"
        variant="ghost"
        size="small"
        onClick={() => copyText(command, "Command")}
      >
        <WorkbenchIcon name="copy" size={13} />
        Copy
      </Button>
      {outcome ? <SplitBar value={outcome} /> : null}
    </div>
  );
}
