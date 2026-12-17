#!/bin/sh
# Starts a throwaway SSH server for the integration tests.
# Usage: test/start-server.sh <debian|alpine> <public-key-file>
# Uses Apple's `container` on macOS and docker elsewhere (override with ENGINE).
set -eu
flavor=$1
public_key=$(cat "$2")
engine=${ENGINE:-$(command -v container >/dev/null 2>&1 && echo container || echo docker)}
name="dsui-ssh-test-$flavor"
case $flavor in
  debian)
    image=${IMAGE:-debian:bookworm-slim}
    setup='apt-get update -qq && apt-get install -y -qq openssh-server >/dev/null' ;;
  alpine)
    image=${IMAGE:-alpine:3.22}
    setup='apk add --no-cache -q openssh-server openssh-keygen' ;;
  *) echo "unknown flavor $flavor" >&2; exit 2 ;;
esac
"$engine" rm -f "$name" >/dev/null 2>&1 || true
"$engine" run -d --name "$name" "$image" sh -c "
  set -e
  $setup
  id tester >/dev/null 2>&1 || { useradd -m -s /bin/sh tester 2>/dev/null || adduser -D -s /bin/sh tester; }
  sed -i 's/^tester:!/tester:*/' /etc/shadow
  for user in root tester; do
    home=\$(eval echo ~\$user)
    mkdir -p \$home/.ssh
    echo '$public_key' > \$home/.ssh/authorized_keys
    chown -R \$user \$home/.ssh
    chmod 700 \$home/.ssh
  done
  ssh-keygen -A >/dev/null
  mkdir -p /run/sshd
  exec /usr/sbin/sshd -D -e -o PasswordAuthentication=no
" >/dev/null
echo "$name"
