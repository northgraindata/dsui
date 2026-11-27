/* Who may do what, and how the server is set. */
import { useState } from "react";
import {
  Choice,
  Empty,
  Search,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { Panel, Tabs } from "../shared/ui";
import { accounts, roles, settings } from "./ops";
import { Header } from "./parts";

function Users() {
  return (
    <Panel flush>
      <div className="ax-table ck-users" data-dsui-scroll>
        <div className="ax-thead">
          <span>User</span>
          <span>Roles</span>
          <span>Signs in with</span>
          <span>May connect from</span>
          <span>Defined in</span>
        </div>
        {accounts.map((item) => (
          <div className="ax-tr ax-tr-static" key={item.name}>
            <strong>{item.name}</strong>
            <span className="ck-chips">
              {item.roles.map((role) => (
                <code key={role}>{role}</code>
              ))}
              {item.roles.length ? null : <small>None</small>}
            </span>
            <span>{item.auth}</span>
            <span>{item.hosts}</span>
            <span>{item.storage}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Roles() {
  return (
    <Panel flush>
      <div className="ax-table ck-roles" data-dsui-scroll>
        <div className="ax-thead">
          <span>Role</span>
          <span>Grants</span>
          <span>Held by</span>
        </div>
        {roles.map((item) => (
          <div className="ax-tr ax-tr-static" key={item.name}>
            <strong>{item.name}</strong>
            <span className="ck-two">
              {item.grants.map((grant) => (
                <code key={grant}>{grant}</code>
              ))}
            </span>
            <span className="ck-engine">
              {accounts
                .filter((account) => account.roles.includes(item.name))
                .map((account) => account.name)
                .join(", ") || "No one"}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function Access() {
  const [tab, setTab] = useState("Users");
  return (
    <>
      <Header art="users" title="Access" />
      <Tabs tabs={["Users", "Roles"]} value={tab} onChange={setTab} />
      {tab === "Users" ? <Users /> : <Roles />}
    </>
  );
}

export function Settings() {
  const [filters, setFilters] = useRemembered("ck:settings", {
    text: "",
    scope: "",
    show: "changed",
  });
  const matching = settings.filter(
    (item) =>
      (!filters.scope || item.scope === filters.scope) &&
      `${item.name} ${item.description}`
        .toLowerCase()
        .includes(filters.text.toLowerCase()),
  );
  const rows = matching.filter(
    (item) => filters.show === "all" || item.changed,
  );
  const { visible, pager } = usePages(
    "ck:settings",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Header art="deployment" title="Settings" />
      <Toolbar>
        <Segments
          label="Show"
          value={filters.show}
          onChange={(show) => setFilters({ ...filters, show })}
          options={[
            {
              value: "changed",
              label: "Changed",
              count: matching.filter((item) => item.changed).length,
            },
            { value: "all", label: "All", count: matching.length },
          ]}
        />
        <Search
          label="Search settings"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Every kind"
          value={filters.scope}
          options={unique(settings.map((item) => item.scope))}
          onChange={(scope) => setFilters({ ...filters, scope })}
        />
      </Toolbar>
      <Panel flush>
        <div className="ax-table ck-settings" data-dsui-scroll>
          <div className="ax-thead">
            <span>Setting</span>
            <span>Value</span>
            <span>Default</span>
            <span>Kind</span>
          </div>
          {visible.map((item) => (
            <div className="ax-tr ax-tr-static" key={item.name}>
              <span className="ck-two">
                <code>{item.name}</code>
                <small>{item.description}</small>
              </span>
              <code className={item.changed ? "ck-changed" : undefined}>
                {item.value}
              </code>
              <code className="ck-type">{item.standard}</code>
              <span>{item.scope}</span>
            </div>
          ))}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ text: "", scope: "", show: "all" })}
          />
        )}
      </Panel>
    </>
  );
}
