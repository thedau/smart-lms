#!/usr/bin/env bash
set -euo pipefail
umask 077
# Run through SSM as root on the dedicated host. Build/test never execute this script.
release_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
case "$release_dir" in /opt/smart-lms/releases/*) ;; *) echo 'Release must be under /opt/smart-lms/releases'; exit 1;; esac
shared=/opt/smart-lms/shared
test -s "$shared/.env"
test -s "$shared/certs/global-bundle.pem"
test "$(id -u)" -eq 0
id smart-lms >/dev/null
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)'
chown root:smart-lms "$shared" "$shared/.env"
chmod 750 "$shared"
chmod 640 "$shared/.env"
install -d -o smart-lms -g smart-lms -m 750 "$shared/uploads"
chown -R smart-lms:smart-lms "$release_dir/backend"
cd "$release_dir/backend"
runuser -u smart-lms -- npm ci --include=dev
runuser -u smart-lms -- npm run build
runuser -u smart-lms -- node --env-file="$shared/.env" dist/check-config.js
# Apply compatible forward migrations before cutover; a backup is required before release.
runuser -u smart-lms -- node --env-file="$shared/.env" dist/migrate.js
runuser -u smart-lms -- npm prune --omit=dev
chown -R root:smart-lms "$release_dir/backend"
ORIGIN_SECRET="$(node --env-file="$shared/.env" -e 'process.stdout.write(process.env.ORIGIN_SECRET||"")')"
[[ "$ORIGIN_SECRET" =~ ^[[:alnum:]]{64}$ ]] || { echo 'Invalid origin secret configuration'; exit 1; }
export ORIGIN_SECRET
state_dir="$(mktemp -d "$shared/release-state.XXXXXX")"
previous="$(readlink -f /opt/smart-lms/current || true)"
for file in /etc/nginx/nginx.conf /etc/nginx/conf.d/smart-lms.conf /etc/systemd/system/smart-lms.service; do
  if test -f "$file"; then cp "$file" "$state_dir/$(basename "$file")"; fi
done
rollback() {
  trap - ERR
  for file in /etc/nginx/nginx.conf /etc/nginx/conf.d/smart-lms.conf /etc/systemd/system/smart-lms.service; do
    if test -f "$state_dir/$(basename "$file")"; then cp "$state_dir/$(basename "$file")" "$file"; fi
  done
  if test -n "$previous"; then ln -sfn "$previous" /opt/smart-lms/current; systemctl daemon-reload; systemctl restart smart-lms || true; fi
  nginx -t && systemctl reload nginx || true
  echo 'Release failed. Previous files restored where available; database migrations were not reversed.' >&2
}
trap rollback ERR
envsubst '${ORIGIN_SECRET}' < "$release_dir/deploy/nginx.aws.conf.template" > "$state_dir/smart-lms.rendered.conf"
install -m 600 "$state_dir/smart-lms.rendered.conf" /etc/nginx/conf.d/smart-lms.conf
install -m 644 "$release_dir/deploy/nginx.conf" /etc/nginx/nginx.conf
nginx -t
install -m 644 "$release_dir/deploy/smart-lms.service" /etc/systemd/system/smart-lms.service
ln -sfn "$release_dir" /opt/smart-lms/current
systemctl daemon-reload
systemctl enable smart-lms nginx
systemctl restart smart-lms
healthy=false
for attempt in $(seq 1 30); do
  if curl --fail --silent http://127.0.0.1:3000/api/v1/health >/dev/null; then healthy=true; break; fi
  sleep 2
done
$healthy
systemctl restart nginx
printf 'X-Lms-Origin: %s\n' "$ORIGIN_SECRET" | curl --fail --silent --header @- http://127.0.0.1/api/v1/health >/dev/null
trap - ERR
echo 'Release healthy. Keep the previous release and a reviewed database backup for rollback.'
