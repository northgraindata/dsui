/* The assistant is a drawer; here it stands open beside an empty page. */
import "../shared/base.css";
import "./styles.css";
import { Panel } from "./panel";

export const Page = () => (
  <div className="as-stage">
    <Panel />
  </div>
);
export const SideNav = () => null;
