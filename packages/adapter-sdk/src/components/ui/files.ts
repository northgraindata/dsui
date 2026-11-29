/** Saves a file an action returned as `{ filename, base64 }`. */
export function saveFile(value: unknown): void {
  const file = value as { filename?: unknown; base64?: unknown } | undefined;
  if (typeof file?.filename !== "string" || typeof file.base64 !== "string")
    throw new Error("The download returned no file.");
  const bytes = Uint8Array.from(atob(file.base64), (char) =>
    char.charCodeAt(0),
  );
  const url = URL.createObjectURL(new Blob([bytes]));
  const link = document.createElement("a");
  link.href = url;
  link.download = file.filename;
  link.click();
  URL.revokeObjectURL(url);
}
