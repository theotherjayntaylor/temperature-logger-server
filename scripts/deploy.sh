#!/usr/bin/env bash
# Deploys the latest commit on this production host: pulls the latest code,
# installs any new Python/Node dependencies, rebuilds the frontend, and
# restarts the fastapi-web service. Run this ON the production server itself
# (not from a dev machine) - it does no remote/SSH work of its own.
#
# Usage: scripts/deploy.sh
#
# Doesn't touch the database - see README.md's "Database" section for any
# schema changes a given release needs; apply those by hand first.
set -euo pipefail

# Resolves the repo root relative to this script, so it can be invoked from
# any working directory (same approach as scripts/inactivity_check.py).
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

SERVICE_NAME="fastapi-web"
VENV_PIP="$REPO_ROOT/.venv/bin/pip"

echo "==> Checking branch and working tree"
CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" != "master" ]; then
  echo "On branch '$CURRENT_BRANCH', not 'master' - aborting. Switch branches first if this is intentional." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree has uncommitted changes - aborting. Commit, stash, or discard them first:" >&2
  git status --short
  exit 1
fi

echo "==> Pulling latest code"
git pull --ff-only

echo "==> Installing server dependencies"
if [ ! -x "$VENV_PIP" ]; then
  echo "No virtualenv found at $REPO_ROOT/.venv - see README.md's Setup section." >&2
  exit 1
fi
"$VENV_PIP" install -r requirements.txt

echo "==> Building client"
(cd client && npm ci && npm run build)

echo "==> Restarting $SERVICE_NAME"
sudo systemctl restart "$SERVICE_NAME"

echo "==> Verifying $SERVICE_NAME is running"
sleep 2
if systemctl is-active --quiet "$SERVICE_NAME"; then
  echo "Deploy complete - $SERVICE_NAME is active."
else
  echo "$SERVICE_NAME is not active after restart - check: sudo journalctl -u $SERVICE_NAME -n 50" >&2
  exit 1
fi
