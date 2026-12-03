/* The plugin has no sidebar of its own: the application's stays. */
import "../shared/base.css";
import "../shared/records.css";
import "./styles.css";
import { serviceById } from "./data";
import { Home } from "./home";
import { ServicePage } from "./service";

export function Page({ path }: { path: string }) {
  const service = serviceById.get(path.split("/services/")[1] ?? "");
  return service ? (
    <ServicePage key={service.id} service={service} />
  ) : (
    <Home />
  );
}
export const SideNav = () => null;
