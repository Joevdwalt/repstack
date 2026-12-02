#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

project_name=${CLOUDFLARE_PAGES_PROJECT:-setbook-gym}
database_name=${CLOUDFLARE_D1_DATABASE:-${project_name}-workouts}

if [[ -f wrangler.json ]]; then
  node -e '
    const config = require("./wrangler.json");
    if (config.name !== process.argv[1] || config.d1_databases?.[0]?.database_name !== process.argv[2]) {
      console.error("wrangler.json targets a different Pages project or database. Move it before provisioning a different target.");
      process.exit(1);
    }
  ' "$project_name" "$database_name"
fi

database_id() {
  ./node_modules/.bin/wrangler d1 list --json | node -e '
    const databases = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const database = databases.find(entry => entry.name === process.argv[1]);
    if (database) process.stdout.write(database.uuid);
  ' "$database_name"
}

id=$(database_id)
if [[ -z "$id" ]]; then
  ./node_modules/.bin/wrangler d1 create "$database_name" --update-config=false
  id=$(database_id)
fi

node -e '
  const [name, database_name, database_id] = process.argv.slice(1);
  if (!database_id) {
    console.error("Could not resolve the Cloudflare D1 database ID.");
    process.exit(1);
  }
  const config = {
    name,
    pages_build_output_dir: "./dist",
    compatibility_date: "2026-12-01",
    compatibility_flags: ["nodejs_compat"],
    d1_databases: [{ binding: "DB", database_name, database_id }],
    env: { preview: { d1_databases: [] } }
  };
  require("node:fs").writeFileSync("wrangler.json", JSON.stringify(config, null, 2) + "\n");
' "$project_name" "$database_name" "$id"
