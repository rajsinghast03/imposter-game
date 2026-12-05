"""Telegram bot for the word generator. Runs forever (systemd), long-polling —
no public URL or HTTPS needed on the VM. Only TELEGRAM_OWNER_ID can use it.

Commands:
  /generate <category> [n]   generate words now
  /newcat <emoji> <name>     create a new AI category and fill it with 30 words
  /remove <word>             delete an AI word from every category
  /stats                     word counts per category
  /pause, /resume            stop/start the daily cron run
Buttons on batch messages: undo the whole batch, or ❌ single words.
"""
import asyncio
import html
import logging

from telegram import BotCommand, BotCommandScopeChat, InlineKeyboardMarkup, Update
from telegram.ext import (Application, CallbackQueryHandler, CommandHandler,
                          ContextTypes, filters)

import config
import notify
import store
from generate import generate_for

log = logging.getLogger("bot")
OWNER = int(config.env("TELEGRAM_OWNER_ID"))
ONLY_OWNER = filters.User(user_id=OWNER)


async def help_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(__doc__.split("Commands:")[1].strip())


async def stats_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    cats = await asyncio.to_thread(store.list_categories)
    lines, total = [], 0
    for cid, doc in sorted(cats.items(), key=lambda kv: kv[1].get("name", kv[0])):
        hand, ai_n = len(doc.get("entries", [])), len(doc.get("aiEntries", []))
        total += hand + ai_n
        lines.append(f"{doc.get('emoji', '')} {doc.get('name', cid)}: {hand} + {ai_n} AI")
    paused = await asyncio.to_thread(store.is_paused)
    lines.append(f"\nTotal: {total} words · daily run {'⏸ paused' if paused else '▶️ on'}")
    await update.message.reply_text("\n".join(lines))


async def generate_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    if not ctx.args:
        await update.message.reply_text("Usage: /generate <category> [n]   e.g. /generate movies 10")
        return
    n = config.WORDS_PER_CATEGORY
    args = list(ctx.args)
    if args[-1].isdigit():
        n = max(1, min(40, int(args.pop())))
    found = await asyncio.to_thread(store.find_category, " ".join(args))
    if not found:
        await update.message.reply_text(f"No category matching '{' '.join(args)}'. Try /stats.")
        return
    cid, doc = found
    await update.message.reply_text(f"⏳ Generating {n} words for {doc.get('name', cid)}…")
    try:
        report = await asyncio.to_thread(generate_for, cid, doc, n)
    except Exception as exc:
        log.exception("generate failed")
        await update.message.reply_text(f"⚠️ Failed: {exc}")
        return
    if not report["accepted"]:
        await update.message.reply_text(
            f"Nothing new passed the checks ({len(report['rejected'])} rejected). Try again."
        )
    # On success, generate_for already sent the batch message with buttons.


async def newcat_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    if len(ctx.args) < 2:
        await update.message.reply_text("Usage: /newcat <emoji> <name>   e.g. /newcat 🎵 Bollywood Songs")
        return
    emoji, name = ctx.args[0], " ".join(ctx.args[1:])[:40]
    try:
        cid = await asyncio.to_thread(store.create_ai_category, name, emoji)
    except ValueError as exc:
        await update.message.reply_text(str(exc))
        return
    await update.message.reply_text(f"✅ Created {emoji} {name}. Filling it with 30 words…")
    doc = await asyncio.to_thread(store.get_category, cid)
    report = await asyncio.to_thread(generate_for, cid, doc, 30)
    if not report["accepted"]:
        await update.message.reply_text("⚠️ No words passed the checks. Try /generate " + cid)


async def remove_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    word = " ".join(ctx.args).strip()
    if not word:
        await update.message.reply_text("Usage: /remove <word>")
        return
    hit = await asyncio.to_thread(store.remove_word_anywhere, word)
    await update.message.reply_text(
        f"🗑 Removed '{word}' from {', '.join(hit)}" if hit
        else f"'{word}' isn't an AI word (hand-written words live in seed-data.ts)."
    )


async def pause_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    await asyncio.to_thread(store.set_paused, True)
    await update.message.reply_text("⏸ Daily generation paused. /resume to turn it back on.")


async def resume_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    await asyncio.to_thread(store.set_paused, False)
    await update.message.reply_text("▶️ Daily generation resumed.")


async def on_button(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    if query.from_user.id != OWNER:
        await query.answer()
        return
    kind, batch_id, *rest = query.data.split(":")
    batch = await asyncio.to_thread(store.get_batch, batch_id)
    if not batch:
        await query.answer("Batch not found", show_alert=True)
        return

    if kind == "u":
        n = await asyncio.to_thread(store.undo_batch, batch_id)
        await query.answer(f"Undid {n} words")
        await query.edit_message_text(
            query.message.text_html + f"\n\n↩️ <b>Undone</b> ({n} removed)",
            parse_mode="HTML",
        )
        return

    if kind == "r":
        word = batch["words"][int(rest[0])]["word"]
        await asyncio.to_thread(store.remove_words, batch["categoryId"], {word})
        await query.answer(f"Removed {word}")
        # Rebuild buttons with only the words still live.
        doc = await asyncio.to_thread(store.get_category, batch["categoryId"]) or {}
        live = {e["word"] for e in doc.get("aiEntries", [])}
        kb = notify.batch_keyboard(batch_id, batch["words"])
        kb["inline_keyboard"] = [kb["inline_keyboard"][0]] + [
            [b for b in row if batch["words"][int(b["callback_data"].split(":")[2])]["word"] in live]
            for row in kb["inline_keyboard"][1:]
        ]
        kb["inline_keyboard"] = [row for row in kb["inline_keyboard"] if row]
        await query.edit_message_reply_markup(InlineKeyboardMarkup.de_json(kb, query.get_bot()))
        await query.message.reply_text(f"🗑 Removed <s>{html.escape(word)}</s>", parse_mode="HTML")


# (command, handler, description shown in Telegram's "/" menu)
COMMANDS = [
    ("generate", generate_cmd, "Generate words now: /generate movies 10"),
    ("newcat", newcat_cmd, "New AI category: /newcat 🎵 Bollywood Songs"),
    ("stats", stats_cmd, "Word counts per category"),
    ("remove", remove_cmd, "Delete an AI word: /remove <word>"),
    ("pause", pause_cmd, "Pause the daily generation"),
    ("resume", resume_cmd, "Resume the daily generation"),
    ("help", help_cmd, "Show all commands"),
]


async def register_menu(app: Application) -> None:
    """Fills Telegram's "/" command menu — only in the owner's chat, so nobody
    else even sees what the bot can do."""
    await app.bot.set_my_commands(
        [BotCommand(name, desc) for name, _, desc in COMMANDS],
        scope=BotCommandScopeChat(chat_id=OWNER),
    )


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)  # don't log the token-bearing URLs
    app = (Application.builder().token(config.env("TELEGRAM_BOT_TOKEN"))
           .post_init(register_menu).build())
    app.add_handler(CommandHandler("start", help_cmd, filters=ONLY_OWNER))
    for name, fn, _ in COMMANDS:
        app.add_handler(CommandHandler(name, fn, filters=ONLY_OWNER))
    app.add_handler(CallbackQueryHandler(on_button))
    log.info("Bot running (owner %s)", OWNER)
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
