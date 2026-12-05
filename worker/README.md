# Word generator worker

Keeps the game's categories growing so words don't repeat. Words are added on
demand from the Telegram bot (no scheduled runs). Runs on a VM:

- **`generate.py`** does the work. For a category it asks an AI model
  for new words + imposter hints, filters them through `validate.py` (removes
  duplicates/near-duplicates, hints that give the word away, profanity), then a
  second AI call **judges hint difficulty**: it lists every word in the category a
  hint could fit, and only **medium** hints are kept (fits its own word + at least
  2 others; fits only itself = too easy, doesn't fit it = too hard). Survivors are
  appended to `categories/{id}.aiEntries` in Firestore. The game picks them
  up on the next load; nothing needs redeploying.
- **`bot.py`** is a Telegram bot (always running, systemd). It's button-driven:
  `/start` → **➕ Add words** → pick a category → pick 5/10/20, or
  **🆕 New category** → send a name → pick an icon (fills it with 30 words).
  **Hints are never shown** (the people using the bot play the game too). The
  person who asked sees the new **words** as buttons: tap to drop ❌ / keep ✅,
  then **➕ Add**. Nothing is in the game until then. Everyone else (including
  the owner's copy of a friend's batch) only sees "✅ 8 new words added to Foods"
  with an **↩️ Undo** button.

## Friends

Share the bot link (`t.me/<your_bot>`) with friends. They tap **🙋 Request access**,
you get **✅ Allow / ⛔ Deny**. Approved friends are stored in Firestore
`botUsers/{telegramId}`. Who can do what:

| | Owner (`TELEGRAM_OWNER_ID`) | Friend |
|---|---|---|
| Add words / new category / stats | ✅ (up to 40 at a time) | ✅ (up to 20) |
| Undo a batch | any batch | only their own |
| `/friends`, `/remove <word>` | ✅ | — |
| 🗂 **Manage words** (`/manage`): see and delete any word or category | ✅ | — |

You get a copy of every batch a friend adds, with your own Undo button.

**🗂 Manage words** shows every word (hand-written and 🤖 AI-added, no hints) so you
can select and delete them, clear a category's AI or all words, or delete a whole
category. Deletes ask for confirmation and can't be undone. The game hides any
category with fewer than 2 words. Hand-written words and categories come from
`src/game/seed-data.ts`, so `npm run seed` would bring deleted ones back.

Hand-written words stay in `src/game/seed-data.ts` (`entries`); AI words live
in `aiEntries`. `npm run seed` never touches `aiEntries` or AI-created categories.

| File | Role |
|---|---|
| `config.py` | loads `.env`, Firestore client (Admin SDK) |
| `ai.py` | the only provider-specific code (`openai_compat`, `anthropic`, `mock`) |
| `validate.py` | quality gate |
| `store.py` | all Firestore reads/writes, undo |
| `generate.py` | word generation (used by the bot, also a CLI) |
| `notify.py` | Telegram messages + buttons |
| `bot.py` | Telegram commands and button handling |

## One-time setup

**1. Telegram bot.** In Telegram, message `@BotFather` → `/newbot` → copy the token.
Message `@userinfobot` to get your numeric user id.

**2. On the VM** (Python 3.10+):
```bash
git clone https://github.com/rajsinghast03/imposter-game.git ~/imposter-game
cd ~/imposter-game/worker
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env && nano .env        # fill in AI_*, TELEGRAM_*
```

**3. Copy the Firebase key** from your laptop (never commit it):
```bash
scp ~/dev/imposter-game/serviceAccount.json <vm>:~/imposter-game/serviceAccount.json
chmod 600 ~/imposter-game/serviceAccount.json ~/imposter-game/worker/.env   # on the VM
```

**4. Try it safely:**
```bash
.venv/bin/python generate.py --category movies --n 5 --dry-run   # prints words, writes nothing
.venv/bin/python generate.py --category movies --n 5             # real: words + Telegram message
```

**5. Run the bot forever** (user-level systemd, no sudo needed):
```bash
loginctl enable-linger $USER          # keep your services running after logout/reboot
mkdir -p ~/.config/systemd/user
cp imposter-bot.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now imposter-bot
systemctl --user status imposter-bot  # should say active (running)
journalctl --user -u imposter-bot -f  # live logs
```
If `enable-linger` is refused, ask an admin to run `sudo loginctl enable-linger <you>` once.

## Updating

Automatic: `deploy.sh` checks GitHub every 5 minutes. When `main` has new
commits it pulls them, reinstalls packages if needed, restarts the bot, and
messages you "🚀 Bot updated". Install it once (`crontab -e`):
```
*/5 * * * * $HOME/imposter-game/worker/deploy.sh >> $HOME/imposter-game/worker/deploy.log 2>&1
```
Don't edit files inside `~/imposter-game` on the VM; local changes block the pull.
Log: `tail ~/imposter-game/worker/deploy.log`. No message within ~5 minutes of a merge? Check that log first.

Manual (same thing): `cd ~/imposter-game && git pull && systemctl --user restart imposter-bot`

## Testing without spending money
Set `AI_PROVIDER=mock` in `.env`: the "AI" returns random fake words (plus one
duplicate and one give-away hint, to show the filter working).
