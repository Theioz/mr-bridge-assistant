#!/usr/bin/env bash
# Build the app and serve it the way the Docker image does (standalone bundle, NODE_ENV=production),
# so the tests see the production CSP. Started by playwright.config.ts when .env.smoke exists.
set -euo pipefail
cd "$(dirname "$0")/.."
# Exported first so these win over any .env.local, which Next also reads.
set -a
. ./.env.smoke
set +a
npx next build
# In this repo's layout the bundle lands in standalone/web; static files are not copied by Next.
cp -R .next/static .next/standalone/web/.next/
cp -R public .next/standalone/web/
cd .next/standalone/web
PORT=3000 HOSTNAME=localhost exec node server.js
