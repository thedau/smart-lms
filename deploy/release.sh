#!/usr/bin/env bash
set -euo pipefail
# Called from an extracted, immutable release directory on EC2 through SSM.
release_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
shared=/opt/smart-lms/shared
test -s "$shared/.env"
test -s "$shared/certs/global-bundle.pem"
ln -sfn "$shared/.env" "$release_dir/deploy/.env"
ln -sfn "$shared/certs" "$release_dir/deploy/certs"
cd "$release_dir/deploy"
docker compose -f compose.aws.yml build backend
docker compose -f compose.aws.yml run --rm --no-deps backend npm run config:check
# Apply compatible, forward-only migrations before replacing the running app.
docker compose -f compose.aws.yml run --rm --no-deps backend npm run migration:run:prod
docker compose -f compose.aws.yml up -d --wait --wait-timeout 180
docker compose -f compose.aws.yml exec -T backend node -e 'fetch("http://localhost:3000/api/v1/health").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'
ln -sfn "$release_dir" /opt/smart-lms/current
echo 'Deployment healthy. Keep previous release for rollback; review DB compatibility before rollback.'
