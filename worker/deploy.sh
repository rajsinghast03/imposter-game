#!/usr/bin/env bash
# Auto-deploy for the VM. Cron runs this every 5 minutes:
#   */5 * * * * $HOME/imposter-game/worker/deploy.sh >> $HOME/imposter-game/worker/deploy.log 2>&1
# If main has new commits: pull, reinstall packages if requirements.txt changed,
# restart the bot if anything under worker/ changed, and say so on Telegram.
set -euo pipefail
cd "$(dirname "$0")/.."

exec 9>/tmp/imposter-deploy.lock
flock -n 9 || exit 0                                   # previous run still going

export XDG_RUNTIME_DIR="/run/user/$(id -u)"            # cron lacks it; systemctl --user needs it

git fetch -q origin main
old=$(git rev-parse HEAD)
[ "$old" = "$(git rev-parse origin/main)" ] && exit 0  # nothing new

git merge -q --ff-only origin/main
new=$(git rev-parse --short HEAD)
echo "$(date -Is) updated ${old:0:7} -> $new"

if ! git diff --quiet "$old" HEAD -- worker/requirements.txt; then
    worker/.venv/bin/pip install -q -r worker/requirements.txt
fi

if ! git diff --quiet "$old" HEAD -- worker/; then
    systemctl --user restart imposter-bot
    msg="🚀 Bot updated to $new: $(git log -1 --format=%s)"
    (cd worker && .venv/bin/python -c 'import sys, notify; notify.send_text(sys.argv[1])' "$msg") || true
fi
