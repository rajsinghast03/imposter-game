# Word generator worker

Keeps the game's categories growing so words don't repeat. Runs on a VM:

- **`generate.py`** runs on cron once a day. For each category it asks an AI model
  for new words + imposter hints, filters them through `validate.py` (removes
  duplicates/near-duplicates, hints that give the word away, profanity), then a
  second AI call **judges hint difficulty**: it lists every word in the category a
  hint could fit, and only **medium** hints are kept (fits its own word + at least
  2 others; fits only itself = too easy, doesn't fit it = too hard). Survivors are
  appended to `categories/{id}.aiEntries` in Firestore. The game picks them
  up on the next load; nothing needs redeploying.
- **`bot.py`** is a Telegram bot (always running, systemd). After every batch it
  sends you the new words with **↩️ Undo batch** and **❌ per-word** buttons.
  Commands: `/generate movies 10`, `/newcat 🎵 Bollywood Songs`, `/remove <word>`,
  `/stats`, `/pause`, `/resume`.

Hand-written words stay in `src/game/seed-data.ts` (`entries`); AI words live
in `aiEntries`. `npm run seed` never touches `aiEntries` or AI-created categories.

| File | Role |
|---|---|
| `config.py` | loads `.env`, Firestore client (Admin SDK) |
| `ai.py` | the only provider-specific code (`openai_compat`, `anthropic`, `mock`) |
| `validate.py` | quality gate |
| `store.py` | all Firestore reads/writes, undo |
| `generate.py` | CLI for cron/bot |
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

**5. Run the bot forever:**
```bash
sed -i "s/YOUR_USER/$USER/g" imposter-bot.service
sudo cp imposter-bot.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now imposter-bot
systemctl status imposter-bot         # should say active (running)
journalctl -u imposter-bot -f         # live logs
```

**6. Daily cron** (`crontab -e`), 3 AM server time:
```
0 3 * * * cd $HOME/imposter-game/worker && .venv/bin/python generate.py >> gen.log 2>&1
```

## Updating
```bash
cd ~/imposter-game && git pull && worker/.venv/bin/pip install -r worker/requirements.txt
sudo systemctl restart imposter-bot
```

## Testing without spending money
Set `AI_PROVIDER=mock` in `.env`: the "AI" returns random fake words (plus one
duplicate and one give-away hint, to show the filter working).
