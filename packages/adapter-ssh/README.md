# SSH server adapter

Inspect a Linux server over SSH and run approved commands on it.
Service id `ssh`, one connection method, private key authentication only.

## Connect

| Field | Default | Meaning |
| --- | --- | --- |
| `host` | | Host name or IP address |
| `port` | `22` | SSH port |
| `username` | | Account on the server |
| `privateKey` | | OpenSSH or PEM private key. Keep it in a secret |
| `keyPassphrase` | | Only for an encrypted key |
| `hostFingerprint` | | Confirmed `SHA256:` fingerprint of the server's host key |
| `connectTimeoutMs` | `15000` | Time allowed to connect |

Leave `hostFingerprint` empty at first.
The service reports the fingerprint the server presents, and nothing authenticates until you save it.
Compare it with the server's console (`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`).
A different key later blocks the service until you confirm the new one.

Services routed through a DSUI Agent need `host:port` in the agent's allowlist.

## What the account can do

The agent has every right of the account you give it.
Membership of the `docker` group, like root, means control of the whole server.
Every action asks for approval, because a command cannot be judged safe from its text.

## Server requirements

Linux with a POSIX `sh`, `base64`, `setsid` and `sha256sum`.
Docker, systemd and `journalctl` are optional, and their views say when they are missing or denied.
`sh -s` must work as the account's login shell command.

## Commands and their results

Each command runs detached and records its result in `~/.dsui/operations/<id>`, so it survives a dropped connection or a DSUI restart.
Repeating an operation id returns the earlier run.
A command whose process vanished without a result, for example after a reboot, reads as `unknown`.
Output keeps the first 512 KB and last 64 KB, and finished records are removed after 30 days when a new command starts.

Secrets are redacted by pattern before output leaves the adapter, which cannot catch every credential.
The raw output stays on the server in a directory only the account can read.

## Tests

`bun test` runs unit tests and a scripted SSH server.
Tests against a real server are skipped unless one is configured:

```sh
ssh-keygen -t ed25519 -N '' -f /tmp/dsui-ssh-test
test/start-server.sh debian /tmp/dsui-ssh-test.pub
DSUI_SSH_TEST_HOST=<container ip> DSUI_SSH_TEST_KEY=/tmp/dsui-ssh-test bun test
```
