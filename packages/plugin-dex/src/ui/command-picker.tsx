import {
  type OutputCommand,
  outputCommandSchema,
  outputCommands,
} from "../contract";
import { ui } from "./host-ui";
// biome-ignore lint/correctness/noUnusedImports: the classic JSX runtime reads React from scope
import { React } from "./react";

const labels: Record<OutputCommand, string> = {
  map: "Map warehouse",
  verify: "Verify project",
  drift: "Check drift",
  inventory: "Refresh tables",
  diagram: "Refresh diagram",
  semantic: "Refresh metrics",
  plans: "Refresh plans",
  coverage: "Refresh coverage",
  incidents: "Refresh incidents",
};

export function commandSummary(commands?: readonly OutputCommand[]) {
  if (!commands || commands.length === outputCommandSchema.options.length)
    return "All commands";
  return commands.map((command) => labels[command]).join(", ");
}

export function CommandPicker({
  commands,
  disabled,
  change,
}: {
  commands: OutputCommand[];
  disabled: boolean;
  change: (commands: OutputCommand[]) => void;
}) {
  const { Button } = ui;
  return (
    <fieldset className="dx-picker" disabled={disabled}>
      <legend>Dex commands</legend>
      <div className="dx-two">
        <Button
          type="button"
          variant="secondary"
          size="small"
          onClick={() => change([...outputCommandSchema.options])}
        >
          Select all
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="small"
          onClick={() => change([])}
        >
          Clear
        </Button>
      </div>
      {outputCommandSchema.options.map((command) => (
        <label key={command}>
          <input
            type="checkbox"
            checked={commands.includes(command)}
            onChange={(event) => {
              change(
                event.target.checked
                  ? [...commands, command]
                  : commands.filter((value) => value !== command),
              );
            }}
          />
          <span>
            {labels[command]}
            <small>{outputCommands[command]}</small>
          </span>
        </label>
      ))}
      {commands.length === 0 && (
        <p role="status" className="dx-muted">
          Select at least one command.
        </p>
      )}
    </fieldset>
  );
}
