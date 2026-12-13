import { Buffer } from "node:buffer";
import {
  type PluginContext,
  PluginRequestError,
} from "@northgraindata/dsui-plugin-sdk";
import { isTextAttachment } from "../attachments/attachments";
import { textPage } from "../attachments/paging";
import { readAttachmentData } from "../storage/database";
import type { Config, Conversation } from "./model";
import { toolInputSchemas } from "./tools";

/** Lines of a text file attached to this conversation, the latest of its name. */
export function readAttachment(
  context: PluginContext<Config>,
  conversation: Conversation,
  raw: unknown,
) {
  const { name, ...range } = toolInputSchemas.read_attachment.parse(raw);
  const files = conversation.messages
    .flatMap((message) => message.attachments)
    .filter((file) => isTextAttachment(file.mediaType));
  const file = [...files].reverse().find((item) => item.name === name);
  if (!file)
    throw new PluginRequestError(
      `No text file named ${name}. Attached: ${files.map((item) => item.name).join(", ") || "none"}`,
      404,
    );
  const data = readAttachmentData(context, conversation.id, file.id);
  return { name, ...textPage(Buffer.from(data, "base64").toString(), range) };
}
