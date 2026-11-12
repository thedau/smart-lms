#!/usr/bin/env bash
set -euo pipefail
# Dedicated native PostgreSQL cluster on the ephemeral CI runner.
test -n "${RUNNER_TEMP:?Run this only on a disposable CI runner}"
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl --fail --silent --show-error https://www.postgresql.org/media/keys/ACCC4CF8.asc -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
codename="$(. /etc/os-release; printf '%s' "$VERSION_CODENAME")"
printf 'deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt %s-pgdg main\n' "$codename" | sudo tee /etc/apt/sources.list.d/lms-pgdg.list >/dev/null
sudo apt-get update -qq
sudo apt-get install -y postgresql-17 postgresql-server-dev-17 build-essential
pg_bin=/usr/lib/postgresql/17/bin
extension_dir="$RUNNER_TEMP/lms-pgvector"
git clone --quiet --depth 1 --branch v0.8.7 https://github.com/pgvector/pgvector.git "$extension_dir"
make -C "$extension_dir" PG_CONFIG="$pg_bin/pg_config" OPTFLAGS="" -j2
sudo make -C "$extension_dir" PG_CONFIG="$pg_bin/pg_config" install
cluster="$(mktemp -d /tmp/lms-postgres.XXXXXX)"
sudo install -d -o postgres -g postgres -m 700 "$cluster"
password_file="$(mktemp /tmp/lms-pg-password.XXXXXX)"
printf '%s\n' lms_ci_only > "$password_file"
sudo chown postgres:postgres "$password_file"
sudo chmod 600 "$password_file"
sudo -u postgres "$pg_bin/initdb" -D "$cluster" -U lms --auth-local=trust --auth-host=scram-sha-256 --pwfile="$password_file"
sudo -u postgres rm -- "$password_file"
sudo -u postgres "$pg_bin/pg_ctl" -D "$cluster" -l "$cluster/server.log" -o '-h 127.0.0.1 -p 55439' -w start
PGPASSWORD=lms_ci_only "$pg_bin/createdb" -h 127.0.0.1 -p 55439 -U lms lms
echo "PG_BIN=$pg_bin" >> "$GITHUB_ENV"
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION vector; SELECT version();'
