import { Act } from "../shared/ui";
import type { Session } from "./activity";

export { ArtHeader as Header } from "../shared/record-parts";
export { objectPath, sessionPath } from "./issues";

export const sqlPath = (sql: string) => `/sql?sql=${encodeURIComponent(sql)}`;

export const minutesSince = (from: Date) =>
  (Number(new Date("2026-11-27T14:00:00")) - Number(from)) / 1000;

/**
 * Cancelling only stops a running statement. A session that idles in a
 * transaction has none, so only ending it releases its locks.
 */
export function SessionActions({
  item,
  iconOnly,
}: {
  item: Session;
  iconOnly?: boolean;
}) {
  return (
    <>
      {item.state === "active" ? (
        <Act
          iconOnly={iconOnly}
          icon="stop"
          label="Cancel query"
          title={`Cancel the query of PID ${item.pid}?`}
          description="The statement stops. The session stays connected."
        />
      ) : null}
      {item.state === "idle" ? null : (
        <Act
          iconOnly={iconOnly}
          icon="close"
          label="Terminate session"
          title={`Terminate PID ${item.pid}?`}
          description={`${item.application} is disconnected and its open transaction is rolled back.`}
        />
      )}
    </>
  );
}
