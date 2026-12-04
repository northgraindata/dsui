/* Copying, which says so only once the clipboard has taken the text. */
import { notify } from "@northgraindata/dsui-ui";

export function copyText(text: string, what: string) {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success(`${what} copied`, { description: text }),
    () =>
      notify.error(`Could not copy the ${what.toLowerCase()}`, {
        description: "The browser did not allow access to the clipboard.",
      }),
  );
}
