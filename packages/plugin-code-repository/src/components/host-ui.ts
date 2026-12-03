import type { UiKit } from "@northgraindata/dsui-ui/kit";

/**
 * Shared components come from the host: importing them would put a second copy
 * of React into this bundle. Only types may be imported, from `/kit`.
 */
export let ui: UiKit;

export function initializeUi(kit: UiKit) {
  ui = kit;
}
