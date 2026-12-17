export type SshErrorCode =
  | "SSH_HOST_KEY_UNCONFIRMED"
  | "SSH_HOST_KEY_CHANGED"
  | "SSH_AUTH_FAILED"
  | "SSH_BAD_KEY"
  | "SSH_UNREACHABLE"
  | "SSH_TIMEOUT"
  | "SSH_CONNECTION_LOST"
  | "SSH_REMOTE_ERROR";

/** The code leads the message: only the message survives the host boundary. */
export class SshError extends Error {
  constructor(
    readonly code: SshErrorCode,
    detail: string,
  ) {
    super(`${code}: ${detail}`);
    this.name = "SshError";
  }
}
