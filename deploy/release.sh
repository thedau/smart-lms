#!/usr/bin/env bash
set -euo pipefail
umask 077
if test "$#" -gt 1 || { test "$#" -eq 1 && test "$1" != --prepare-only; }; then
  echo 'Usage: release.sh [--prepare-only]' >&2; exit 2
fi
# Run through SSM as root on the dedicated host. Build/test never execute this script.
release_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
case "$release_dir" in /opt/smart-lms/releases/*) ;; *) echo 'Release must be under /opt/smart-lms/releases'; exit 1;; esac
shared=/opt/smart-lms/shared
test -s "$shared/.env"
test -s "$shared/certs/global-bundle.pem"
test "$(id -u)" -eq 0
id smart-lms >/dev/null
chown root:smart-lms "$release_dir" "$release_dir/deploy"
chmod 750 "$release_dir" "$release_dir/deploy"
install -d -o smart-lms -g smart-lms -m 750 "$shared/npm-cache"
export npm_config_cache="$shared/npm-cache"
revision="$(basename -- "$release_dir")"
[[ "$revision" =~ ^[a-f0-9]{40}$ ]] || { echo 'Release directory must be a full Git commit SHA'; exit 1; }
install -d -o smart-lms -g smart-lms -m 750 /var/log/smart-lms
touch /var/log/smart-lms/backend.log
chown smart-lms:smart-lms /var/log/smart-lms/backend.log
chmod 640 /var/log/smart-lms/backend.log
printf 'APP_BUILD_REVISION=%s\n' "$revision" > "$release_dir/deploy/release.env"
chmod 640 "$release_dir/deploy/release.env"
chown root:smart-lms "$release_dir/deploy/release.env"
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
# npm inherits umask 077; the runtime group needs read/traverse after ownership changes.
chmod -R u=rwX,g=rX,o= "$release_dir/backend"
runuser -u smart-lms -- node --env-file="$shared/.env" dist/check-config.js
if test "${1:-}" = --prepare-only; then
  echo 'Release prepared and forward migrations applied. Current service and proxy were not switched.'
  exit 0
fi
ORIGIN_SECRET="$(node --env-file="$shared/.env" -e 'process.stdout.write(process.env.ORIGIN_SECRET||"")')"
[[ "$ORIGIN_SECRET" =~ ^[[:alnum:]]{64}$ ]] || { echo 'Invalid origin secret configuration'; exit 1; }
export ORIGIN_SECRET
state_dir="$(mktemp -d "$shared/release-state.XXXXXX")"
previous="$(readlink -f /opt/smart-lms/current || true)"
for file in /etc/nginx/nginx.conf /etc/nginx/conf.d/smart-lms.conf /etc/nginx/conf.d/smart-lms-realip.inc /etc/systemd/system/smart-lms-proxy-trust.service /etc/systemd/system/smart-lms-proxy-trust.timer /etc/systemd/system/smart-lms.service /etc/systemd/system/smart-lms-logrotate.service /etc/systemd/system/smart-lms-logrotate.timer /etc/logrotate.d/smart-lms /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json; do
  if test -f "$file"; then cp "$file" "$state_dir/$(basename "$file")"; fi
done
rollback() {
  trap - ERR
  for file in /etc/nginx/nginx.conf /etc/nginx/conf.d/smart-lms.conf /etc/nginx/conf.d/smart-lms-realip.inc /etc/systemd/system/smart-lms-proxy-trust.service /etc/systemd/system/smart-lms-proxy-trust.timer /etc/systemd/system/smart-lms.service /etc/systemd/system/smart-lms-logrotate.service /etc/systemd/system/smart-lms-logrotate.timer /etc/logrotate.d/smart-lms /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json; do
    if test -f "$state_dir/$(basename "$file")"; then cp "$state_dir/$(basename "$file")" "$file"; fi
  done
  if test -n "$previous"; then ln -sfn "$previous" /opt/smart-lms/current; systemctl daemon-reload; systemctl restart smart-lms || true; else systemctl stop smart-lms || true; fi
  if test -f /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json; then
    /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json || true
  fi
  nginx -t && systemctl reload nginx || true
  echo 'Release failed. Previous files restored where available; database migrations were not reversed.' >&2
}
trap rollback ERR
envsubst '${ORIGIN_SECRET}' < "$release_dir/deploy/nginx.aws.conf.template" > "$state_dir/smart-lms.rendered.conf"
install -m 600 "$state_dir/smart-lms.rendered.conf" /etc/nginx/conf.d/smart-lms.conf
install -m 644 "$release_dir/deploy/nginx.conf" /etc/nginx/nginx.conf
node "$release_dir/deploy/refresh-proxy-trust.mjs"
nginx -t
install -m 644 "$release_dir/deploy/smart-lms.service" /etc/systemd/system/smart-lms.service
ln -sfn "$release_dir" /opt/smart-lms/current
install -m 644 "$release_dir/deploy/smart-lms-logrotate.service" /etc/systemd/system/smart-lms-logrotate.service
install -m 644 "$release_dir/deploy/smart-lms-logrotate.timer" /etc/systemd/system/smart-lms-logrotate.timer
install -m 644 "$release_dir/deploy/logrotate.smart-lms" /etc/logrotate.d/smart-lms
node --env-file="$shared/.env" "$release_dir/deploy/render-log-agent.mjs" /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json
install -m 644 "$release_dir/deploy/smart-lms-proxy-trust.service" /etc/systemd/system/smart-lms-proxy-trust.service
install -m 644 "$release_dir/deploy/smart-lms-proxy-trust.timer" /etc/systemd/system/smart-lms-proxy-trust.timer
systemctl daemon-reload
systemctl enable smart-lms nginx amazon-cloudwatch-agent
systemctl enable --now smart-lms-logrotate.timer smart-lms-proxy-trust.timer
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
