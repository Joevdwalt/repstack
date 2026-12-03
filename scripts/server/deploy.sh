#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

project_name=${CLOUDFLARE_PAGES_PROJECT:-setbook-gym}
branch=${CLOUDFLARE_PAGES_BRANCH:-${CLOUDFLARE_PAGES_PRODUCTION_BRANCH:-main}}

for asset in index.html app.js style.css favicon.png gym-header.webp cloud-sync/cloud-sync.js cloud-sync/cloud-sync.css auth/auth.js auth/auth.css workout/reorder.js workout/collapsible.js workout/reorder.css workout/mobile-controls.css workout/exercise.css rest-timer/rest-timer.css rest-timer/rest-timer.js rest-timer/rest-timer-state.js rest-timer/completion-sound.js background/topography.js background/background.css background/animate-ui-LICENSE.txt; do
  if [[ ! -s "dist/$asset" ]]; then
    printf 'Missing or empty asset: dist/%s\n' "$asset" >&2
    exit 1
  fi
done

if [[ ! -f wrangler.json ]]; then
  printf 'Run task server:db:provision before deploying.\n' >&2
  exit 1
fi

node -e '
  const config = require("./wrangler.json");
  if (config.name !== process.argv[1] || !config.d1_databases?.some(database => database.binding === "DB" && database.database_id)) {
    console.error("wrangler.json is missing the D1 binding for the selected Pages project. Run task server:db:provision.");
    process.exit(1);
  }
' "$project_name"

if [[ "$branch" == "${CLOUDFLARE_PAGES_PRODUCTION_BRANCH:-main}" ]]; then
  ./node_modules/.bin/wrangler d1 migrations apply DB --remote --force
fi

exec ./node_modules/.bin/wrangler pages deploy dist \
  --project-name "$project_name" \
  --branch "$branch"
