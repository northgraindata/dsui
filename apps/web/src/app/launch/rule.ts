export interface Launch {
  /** The address being loaded, and the one the application is served from. */
  path: string;
  base: string;
  reducedMotion: boolean;
}

/**
 * Every load of the home page plays it. A link straight to a service or a
 * failure must never wait for a logo.
 */
export function shouldPlay(launch: Launch): boolean {
  const trimmed = (value: string) => value.replace(/\/+$/, "");
  return !launch.reducedMotion && trimmed(launch.path) === trimmed(launch.base);
}
