#!/usr/bin/env bash
# Build and publish dist/ to the gh-pages branch (GitHub Pages, "deploy from branch").
# Usage: bash scripts/deploy-pages.sh
set -euo pipefail
cd "$(dirname "$0")/.."
REPO_URL=$(git remote get-url origin)
NAME=$(basename -s .git "$REPO_URL")
npm test
MSYS_NO_PATHCONV=1 BASE_PATH="/$NAME/" npm run build
touch dist/.nojekyll
cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C .. config user.name)" -c user.email="$(git -C .. config user.email)" commit -q -m "deploy: $(git -C .. rev-parse --short HEAD)"
git push -q -f "$REPO_URL" gh-pages
rm -rf .git
echo "Deployed $(git -C .. rev-parse --short HEAD) to gh-pages"
