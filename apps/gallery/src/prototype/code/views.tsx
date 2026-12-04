/* The plugin has no sidebar of its own: the application's stays. */
import "../shared/base.css";
import "../shared/records.css";
import "./styles.css";
import { serviceById } from "./data";
import { Explorer } from "./explorer";
import { List } from "./list";
import { ServiceView } from "./service";

export function Page({ path }: { path: string }) {
  const [, id = "", rest = ""] = path.match(/\/services\/([^/]+)(.*)/) ?? [];
  const service = serviceById.get(id);
  if (!service) return <List />;
  const [, connectionId, file = ""] =
    rest.match(/^\/connections\/([^/]+)\/files\/?(.*)/) ?? [];
  const connection = service.connections.find(
    (item) => item.id === connectionId,
  );
  return connection ? (
    <Explorer
      service={service}
      connection={connection}
      file={decodeURIComponent(file)}
    />
  ) : (
    <ServiceView key={service.id} service={service} />
  );
}
export const SideNav = () => null;
