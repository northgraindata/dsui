import {
  type Attachment,
  attachmentType,
  type DraftAttachment,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
} from "../attachments/attachments";
import { validateAttachments } from "../attachments/validation";
import type { IncomingFile } from "./transports/types";

/**
 * Downloads what a chat message carries, under the limits of the web app. A
 * file that cannot be used is named with the reason, so nobody assumes it was read.
 */
export async function chatUploads(
  files: readonly IncomingFile[],
  room: number,
) {
  const uploads: DraftAttachment[] = [];
  const skipped: string[] = [];
  let total = 0;
  const limit = Math.min(MAX_ATTACHMENT_BYTES, room);
  for (const file of files) {
    const skip = (reason: string) => skipped.push(`${file.name}: ${reason}`);
    const mediaType: Attachment["mediaType"] | undefined = attachmentType(
      file.name,
      file.mimeType,
    );
    if (!mediaType) skip("this file type is not supported");
    else if (uploads.length >= MAX_ATTACHMENTS)
      skip(`only ${MAX_ATTACHMENTS} files are read per message`);
    else if (file.size > MAX_FILE_BYTES || total + file.size > limit)
      skip("it is too large");
    else
      try {
        const data = await file.load();
        const upload = {
          id: crypto.randomUUID(),
          name: file.name.slice(0, 255),
          mediaType,
          size: data.length,
          data: data.toString("base64"),
        };
        if (!data.length || data.length > MAX_FILE_BYTES)
          skip("it is empty or too large");
        else if (total + data.length > limit) skip("it is too large");
        else {
          validateAttachments([upload]);
          uploads.push(upload);
          total += data.length;
        }
      } catch {
        skip("it could not be read");
      }
  }
  return { uploads, skipped };
}
