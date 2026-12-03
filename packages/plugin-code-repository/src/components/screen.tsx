import { Explorer } from "./explorer";
import { List } from "./list";
import { React } from "./react";
import { Settings } from "./settings";
import { overviewSchema, type Props, screenProps, useResource } from "./shared";
import { styles } from "./styles";

export function RepositoryScreen({ node, client, renderNode }: Props) {
  const params = screenProps.parse(node.props).props;
  const [refresh, setRefresh] = React.useState(0);
  const overview = useResource(
    client,
    "overview",
    { serviceId: params.serviceId },
    !params.connectionId,
    refresh,
  );
  const data = overview.data ? overviewSchema.parse(overview.data) : undefined;
  const service = data?.services.find((item) => item.id === params.serviceId);
  return (
    <div className="cr-screen">
      <style>{styles}</style>
      {params.connectionId && params.serviceId ? (
        <Explorer
          key={params.connectionId}
          client={client}
          renderNode={renderNode}
          serviceId={params.serviceId}
          connectionId={params.connectionId}
          path={params.path ?? ""}
        />
      ) : params.serviceId ? (
        service && data ? (
          <Settings
            service={service}
            providers={data.providers}
            client={client}
            refresh={() => setRefresh((value) => value + 1)}
          />
        ) : (
          <p>{data ? "Service not found or access denied." : "Loading…"}</p>
        )
      ) : data ? (
        <List client={client} data={data} />
      ) : (
        <p>Loading services…</p>
      )}
      {overview.error && (
        <p role="alert" className="cr-error">
          {overview.error}
        </p>
      )}
    </div>
  );
}
