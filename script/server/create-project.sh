#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

project_name=${CLOUDFLARE_PAGES_PROJECT:-setbook-gym}
production_branch=${CLOUDFLARE_PAGES_PRODUCTION_BRANCH:-main}

exec npx --yes wrangler@4 pages project create "$project_name" \
  --production-branch "$production_branch"
