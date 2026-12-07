import { CodeExplorer } from "@northgraindata/dsui-plugin-sdk";
import { route } from "../model";
import { art } from "./art";
import { ui } from "./host-ui";
import { React } from "./react";
import { type Props, treeSchema, useResource } from "./shared";

/** Reading the saved code, in the host's code explorer. */
export function Explorer({
  client,
  renderNode,
  serviceId,
  connectionId,
  path,
}: Pick<Props, "client" | "renderNode"> & {
  serviceId: string;
  connectionId: string;
  path: string;
}) {
  const tree = useResource(client, "tree", { serviceId, connectionId });
  const data = tree.data ? treeSchema.parse(tree.data) : undefined;
  const { PageHeading } = ui;
  const connection = data?.connection;
  return (
    <>
      <PageHeading
        art={art}
        title={connection?.name ?? "Code"}
        {...(connection
          ? {
              subtitle: [
                connection.repository,
                connection.branch,
                connection.version?.slice(0, 12),
              ]
                .filter(Boolean)
                .join(" · "),
            }
          : {})}
        crumbs={[
          {
            label: "Code repositories",
            onOpen: () => client.navigate?.("/overview"),
          },
          {
            label: "Connections",
            onOpen: () => client.navigate?.(route(serviceId)),
          },
        ]}
      />
      {(tree.error || connection?.error) && (
        <p role="alert" className="cr-error">
          {tree.error ?? connection?.error}
        </p>
      )}
      {data ? (
        renderNode(
          client,
          CodeExplorer({
            title: data.connection.name,
            version: data.connection.version ?? undefined,
            files: data.files,
            path,
            basePath: route(serviceId, connectionId),
            file: { resourceId: "file", input: { serviceId, connectionId } },
            emptyMessage: data.connection.version
              ? "No files in this folder."
              : "Waiting for first fetch…",
          }),
        )
      ) : (
        <p>Loading files…</p>
      )}
    </>
  );
}
