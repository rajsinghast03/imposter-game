"""Telegram bot for adding words to the imposter game.

Runs forever under systemd, long-polling (no public URL needed on the VM).
Everything works through buttons; the slash commands are shortcuts.

Who can use it:
  owner    TELEGRAM_OWNER_ID from .env: everything, plus managing friends and /remove
  friend   approved by the owner (stored in Firestore botUsers/{id}): add words,
           create categories, stats, undo their own batches
  others   see only a "Request access" button; the owner gets Allow/Deny

Hints are never shown in Telegram (the people using the bot play the game too).
The person adding words sees the new words, picks which to keep, and only then
are they added. Everyone else (incl. the owner's copy) only sees a count + Undo.
"""
import asyncio
import html
import logging
import time

from telegram import (BotCommand, BotCommandScopeChat, BotCommandScopeDefault,
                      InlineKeyboardButton as Btn, InlineKeyboardMarkup, Update, User)
from telegram.error import BadRequest, Forbidden
from telegram.ext import (Application, CallbackQueryHandler, CommandHandler,
                          ContextTypes, MessageHandler, filters)

import config
import notify
import store
from generate import generate_for

log = logging.getLogger("bot")
OWNER = int(config.env("TELEGRAM_OWNER_ID"))

FRIEND_SIZES = (5, 10, 20)        # word-count buttons
OWNER_SIZES = (5, 10, 20, 40)
NEW_CATEGORY_WORDS = 30           # words to fill a brand-new category with
EMOJIS = ["🎬", "🎵", "🍔", "⚽", "🏏", "🌍", "🐾", "📺", "🎮", "🚗", "📚", "🎉"]

running: set[int] = set()         # users with a generation in progress (one at a time)

# ---- Roles --------------------------------------------------------------------

_roles: dict[int, tuple[float, str]] = {}  # user id -> (fetched at, role); 60s cache


async def role_of(user_id: int) -> str:
    """'owner' | 'friend' | 'pending' | 'blocked' | 'none'."""
    if user_id == OWNER:
        return "owner"
    cached = _roles.get(user_id)
    if cached and time.monotonic() - cached[0] < 60:
        return cached[1]
    doc = await asyncio.to_thread(store.get_bot_user, user_id)
    role = (doc or {}).get("role", "none")
    _roles[user_id] = (time.monotonic(), role)
    return role


def forget_role(user_id: int) -> None:
    _roles.pop(user_id, None)


def display_name(user: User) -> str:
    return user.full_name or (f"@{user.username}" if user.username else str(user.id))


# ---- Screens (text + buttons) ------------------------------------------------

def kb(rows: list[list[Btn]]) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(rows)


HOME_BTN = Btn("🏠 Menu", callback_data="m:home")


async def home_screen(role: str, first_name: str) -> tuple[str, InlineKeyboardMarkup]:
    text = (
        f"👋 Hi {html.escape(first_name)}!\n\n"
        "I add new words to the <b>Imposter</b> game. Pick what you want to do:"
    )
    rows = [
        [Btn("➕ Add words", callback_data="m:add")],
        [Btn("🆕 New category", callback_data="m:new")],
        [Btn("📊 Stats", callback_data="m:stats"), Btn("❓ Help", callback_data="m:help")],
    ]
    if role == "owner":
        rows.append([Btn("🗂 Manage words", callback_data="x:list"),
                     Btn("👥 Friends", callback_data="m:friends")])
    return text, kb(rows)


def help_text(role: str) -> str:
    lines = [
        "<b>How it works</b>",
        "Tap <b>➕ Add words</b>, pick a category, pick how many. "
        "In about a minute the AI writes new words + hints and checks them.",
        "",
        "Then you see the words (hints stay secret). Tap a word to drop it, "
        "then tap <b>➕ Add</b>. Only the words you kept go into the game.",
        "",
        "Changed your mind later? Tap <b>↩️ Undo</b> on the message.",
        "",
        "<b>Shortcuts</b>",
        "/menu — main menu",
        "/add — add words (or <code>/add movies 10</code>)",
        "/newcat — new category (or <code>/newcat Bollywood Songs</code>)",
        "/stats — words per category",
        "/cancel — stop what you're doing",
    ]
    if role == "owner":
        lines += [
            "",
            "<b>Owner only</b>",
            "/manage — see and delete any word or category",
            "/friends — who can use the bot",
            "/remove <code>word</code> — delete one AI word everywhere",
        ]
    return "\n".join(lines)


async def stats_text() -> str:
    cats = await asyncio.to_thread(store.list_categories)
    lines, total = ["📊 <b>Words per category</b>", ""], 0
    for cid, doc in sorted(cats.items(), key=lambda kv: kv[1].get("name", kv[0]).lower()):
        n = len(doc.get("entries", [])) + len(doc.get("aiEntries", []))
        total += n
        lines.append(f"{doc.get('emoji', '•')} {html.escape(doc.get('name', cid))} — <b>{n}</b>")
    lines += ["", f"Total: <b>{total}</b> words"]
    return "\n".join(lines)


async def category_screen() -> tuple[str, InlineKeyboardMarkup]:
    cats = await asyncio.to_thread(store.list_categories)
    buttons = [
        Btn(f"{doc.get('emoji', '')} {doc.get('name', cid)}".strip(), callback_data=f"a:{cid}")
        for cid, doc in sorted(cats.items(), key=lambda kv: kv[1].get("name", kv[0]).lower())
    ]
    rows = [buttons[i:i + 2] for i in range(0, len(buttons), 2)]
    rows.append([Btn("🆕 New category", callback_data="m:new"), HOME_BTN])
    return "➕ <b>Add words</b>\nWhich category?", kb(rows)


def size_screen(cid: str, doc: dict, role: str) -> tuple[str, InlineKeyboardMarkup]:
    sizes = OWNER_SIZES if role == "owner" else FRIEND_SIZES
    name = f"{doc.get('emoji', '')} {html.escape(doc.get('name', cid))}".strip()
    rows = [[Btn(str(n), callback_data=f"g:{cid}:{n}") for n in sizes],
            [Btn("⬅️ Back", callback_data="m:add")]]
    return f"➕ <b>{name}</b>\nHow many new words?", kb(rows)


async def friends_screen() -> tuple[str, InlineKeyboardMarkup]:
    users = await asyncio.to_thread(store.list_bot_users)
    friends = {u: d for u, d in users.items() if d.get("role") == "friend"}
    pending = {u: d for u, d in users.items() if d.get("role") == "pending"}
    lines = ["👥 <b>Friends</b>", ""]
    rows: list[list[Btn]] = []
    if not friends and not pending:
        lines.append("Nobody yet. Send your friends the bot link; they tap "
                     "<b>Request access</b> and you get Allow/Deny buttons here.")
    for uid, d in friends.items():
        lines.append(f"✅ {html.escape(d.get('name', str(uid)))}")
        rows.append([Btn(f"Remove {d.get('name', uid)}", callback_data=f"kick:{uid}")])
    for uid, d in pending.items():
        lines.append(f"⏳ {html.escape(d.get('name', str(uid)))} (waiting)")
        rows.append([Btn(f"✅ Allow {d.get('name', uid)}", callback_data=f"ok:{uid}"),
                     Btn("⛔ Deny", callback_data=f"no:{uid}")])
    rows.append([HOME_BTN])
    return "\n".join(lines), kb(rows)


# ---- Manage (owner only): see and delete any word or category -----------------

PAGE = 20  # word buttons per page


def words(n: int) -> str:
    return f"{n} word{'s' if n != 1 else ''}"
WHAT = {"ai": "all AI-added words", "all": "ALL words", "cat": "the whole category"}


def all_entries(doc: dict) -> list[tuple[str, bool]]:
    """(word, is_ai) for every word in a category, hand-written first."""
    return ([(e["word"], False) for e in doc.get("entries", [])]
            + [(e["word"], True) for e in doc.get("aiEntries", [])])


def cat_title(cid: str, doc: dict) -> str:
    return html.escape(f"{doc.get('emoji', '')} {doc.get('name', cid)}".strip())


async def manage_list_view() -> tuple[str, InlineKeyboardMarkup]:
    cats = await asyncio.to_thread(store.list_categories)
    buttons = [
        Btn(f"{doc.get('emoji', '')} {doc.get('name', cid)} ({len(all_entries(doc))})".strip(),
            callback_data=f"x:cat:{cid}")
        for cid, doc in sorted(cats.items(), key=lambda kv: kv[1].get("name", kv[0]).lower())
    ]
    rows = [buttons[i:i + 2] for i in range(0, len(buttons), 2)] + [[HOME_BTN]]
    return "🗂 <b>Manage words</b>\nPick a category to see or delete its words.", kb(rows)


def manage_cat_view(cid: str, doc: dict) -> tuple[str, InlineKeyboardMarkup]:
    hand, ai_n = len(doc.get("entries", [])), len(doc.get("aiEntries", []))
    text = (f"🗂 <b>{cat_title(cid, doc)}</b>\n"
            f"{hand} hand-written + {ai_n} AI-added = <b>{hand + ai_n}</b> words")
    if hand + ai_n < 2:
        text += "\n⚠️ Hidden in the game (needs at least 2 words)."
    rows = [[Btn("👀 See & delete words", callback_data=f"x:words:{cid}:0")],
            [Btn("🧹 Delete AI words", callback_data=f"x:ask:ai:{cid}"),
             Btn("🧹 Delete all words", callback_data=f"x:ask:all:{cid}")],
            [Btn("❌ Delete category", callback_data=f"x:ask:cat:{cid}")],
            [Btn("⬅️ Back", callback_data="x:list"), HOME_BTN]]
    return text, kb(rows)


def manage_words_view(cid: str, doc: dict, page: int, marked: set[str]) -> tuple[str, InlineKeyboardMarkup]:
    entries = all_entries(doc)
    pages = max(1, -(-len(entries) // PAGE))
    page = max(0, min(page, pages - 1))
    start = page * PAGE
    buttons = [
        Btn(("🗑 " if w in marked else ("🤖 " if is_ai else "")) + w,
            callback_data=f"x:mark:{cid}:{i}:{page}")
        for i, (w, is_ai) in enumerate(entries[start:start + PAGE], start)
    ]
    rows = [buttons[i:i + 2] for i in range(0, len(buttons), 2)]
    if pages > 1:
        rows.append([Btn("◀️", callback_data=f"x:words:{cid}:{(page - 1) % pages}"),
                     Btn(f"{page + 1}/{pages}", callback_data="x:noop"),
                     Btn("▶️", callback_data=f"x:words:{cid}:{(page + 1) % pages}")])
    if marked:
        rows.append([Btn(f"🗑 Delete {len(marked)} selected", callback_data=f"x:del:{cid}"),
                     Btn("Clear selection", callback_data=f"x:clear:{cid}:{page}")])
    rows.append([Btn("⬅️ Back", callback_data=f"x:cat:{cid}")])
    text = (f"👀 <b>{cat_title(cid, doc)}</b>: {len(entries)} words (🤖 = AI-added)\n"
            "Tap words to select them, then tap <b>Delete</b>.")
    return text, kb(rows)


async def on_manage(update: Update, ctx: ContextTypes.DEFAULT_TYPE, arg: str, show) -> None:
    parts = arg.split(":")
    action, cid = parts[0], (parts[1] if len(parts) > 1 else "")
    marked_by_cat: dict[str, set[str]] = ctx.user_data.setdefault("marked", {})

    if action == "list":
        await show(*await manage_list_view())
        return
    if action == "noop":
        await update.callback_query.answer()
        return
    if action in ("ask", "yes"):  # x:ask:<what>:<cid> / x:yes:<what>:<cid>
        what, cid = parts[1], parts[2]
    doc = await asyncio.to_thread(store.get_category, cid)
    if doc is None:
        text, markup = await manage_list_view()
        await show("That category is gone.\n\n" + text, markup)
        return
    marked = marked_by_cat.setdefault(cid, set())

    if action == "cat":
        marked.clear()
        await show(*manage_cat_view(cid, doc))
    elif action == "words":
        await show(*manage_words_view(cid, doc, int(parts[2]), marked))
    elif action == "mark":
        entries, i = all_entries(doc), int(parts[2])
        if i < len(entries):
            marked.symmetric_difference_update({entries[i][0]})
        await show(*manage_words_view(cid, doc, int(parts[3]), marked))
    elif action == "clear":
        marked.clear()
        await show(*manage_words_view(cid, doc, int(parts[2]), marked))
    elif action == "del":
        n = await asyncio.to_thread(store.delete_words, cid, set(marked))
        marked.clear()
        doc = await asyncio.to_thread(store.get_category, cid) or {}
        text, markup = manage_words_view(cid, doc, 0, marked)
        await show(f"🗑 Deleted {words(n)}.\n\n" + text, markup)
    elif action == "ask":
        count = {"ai": len(doc.get("aiEntries", [])), "all": len(all_entries(doc))}.get(what)
        detail = f" ({words(count)})" if count is not None else f" and its {words(len(all_entries(doc)))}"
        await show(f"⚠️ Delete {WHAT[what]} in <b>{cat_title(cid, doc)}</b>{detail}?\n"
                   "This can't be undone.",
                   kb([[Btn("Yes, delete", callback_data=f"x:yes:{what}:{cid}"),
                        Btn("Cancel", callback_data=f"x:cat:{cid}")]]))
    elif action == "yes":
        if what == "cat":
            await asyncio.to_thread(store.delete_category, cid)
            text, markup = await manage_list_view()
            await show(f"❌ Deleted <b>{cat_title(cid, doc)}</b>.\n\n" + text, markup)
            return
        n = await asyncio.to_thread(store.clear_words, cid, what == "ai")
        doc = await asyncio.to_thread(store.get_category, cid) or {}
        text, markup = manage_cat_view(cid, doc)
        await show(f"🧹 Deleted {words(n)}.\n\n" + text, markup)
    else:
        await update.callback_query.answer()


async def manage_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    text, markup = await manage_list_view()
    await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)


# ---- Command menus ("/" list in Telegram) --------------------------------------

FRIEND_COMMANDS = [
    ("menu", "Main menu"),
    ("add", "Add words to a category"),
    ("newcat", "Create a new category"),
    ("stats", "Words per category"),
    ("help", "How it works"),
    ("cancel", "Stop what you're doing"),
]
OWNER_COMMANDS = FRIEND_COMMANDS + [
    ("manage", "See and delete words and categories"),
    ("friends", "Who can use the bot"),
    ("remove", "Delete an AI word: /remove <word>"),
]


async def set_menu(app: Application, chat_id: int, commands: list[tuple[str, str]]) -> None:
    try:
        await app.bot.set_my_commands([BotCommand(c, d) for c, d in commands],
                                      scope=BotCommandScopeChat(chat_id=chat_id))
    except (BadRequest, Forbidden):
        log.warning("couldn't set the command menu for %s", chat_id)


async def clear_menu(app: Application, chat_id: int) -> None:
    try:
        await app.bot.delete_my_commands(scope=BotCommandScopeChat(chat_id=chat_id))
    except (BadRequest, Forbidden):
        pass


async def post_init(app: Application) -> None:
    await app.bot.set_my_commands([BotCommand("start", "Open the bot")],
                                  scope=BotCommandScopeDefault())
    await set_menu(app, OWNER, OWNER_COMMANDS)
    for uid in await asyncio.to_thread(store.list_bot_users, "friend"):
        await set_menu(app, uid, FRIEND_COMMANDS)


# ---- Generation (runs in the background so the bot stays responsive) ----------

async def run_generation(app: Application, user: User, chat_id: int, cid: str, n: int) -> None:
    try:
        doc = await asyncio.to_thread(store.get_category, cid) or {}
        report = await asyncio.to_thread(
            generate_for, cid, doc, n, send=False, review=True,
            created_by=user.id, created_by_name=display_name(user))
        if not report["accepted"]:
            name = f"{doc.get('emoji', '')} {doc.get('name', cid)}".strip()
            await app.bot.send_message(
                chat_id, f"😕 None of the new words for {html.escape(name)} passed the quality "
                "checks this time. Try again in a minute.",
                parse_mode="HTML", reply_markup=kb([[Btn("🔁 Try again", callback_data=f"g:{cid}:{n}")]]))
            return
        batch = await asyncio.to_thread(store.get_batch, report["batch"])
        await app.bot.send_message(chat_id, *review_view(report["batch"], batch), parse_mode="HTML")
    except Exception as exc:
        log.exception("generation failed for %s", cid)
        await app.bot.send_message(chat_id, f"⚠️ Something went wrong: {html.escape(str(exc))[:300]}",
                                   parse_mode="HTML")
    finally:
        running.discard(user.id)


# ---- Review screen: the adder sees the words (never hints) and picks which to add ----

def review_view(batch_id: str, batch: dict) -> tuple[str, InlineKeyboardMarkup]:
    words, dropped = batch["words"], set(batch.get("excluded", []))
    keep = len(words) - len(dropped)
    text = (f"📝 <b>{len(words)} new words for {html.escape(batch.get('categoryName', ''))}</b>\n"
            "Tap a word to drop it ❌, tap again to keep it ✅.\n"
            "Nothing is in the game until you tap <b>Add</b>.")
    buttons = [Btn(("❌ " if i in dropped else "✅ ") + w["word"], callback_data=f"t:{batch_id}:{i}")
               for i, w in enumerate(words)]
    rows = [buttons[i:i + 2] for i in range(0, len(buttons), 2)]
    rows.append([Btn(f"➕ Add {keep} word{'s' if keep != 1 else ''}", callback_data=f"p:{batch_id}"),
                 Btn("🗑 Discard all", callback_data=f"d:{batch_id}")])
    return text, kb(rows)


def published_view(batch_id: str, category: str, added: list[dict]) -> tuple[str, InlineKeyboardMarkup]:
    lines = [notify.batch_text(category, len(added)), ""]
    lines += [f"• {html.escape(w['word'])}" for w in added]
    undo = InlineKeyboardMarkup.de_json(notify.batch_keyboard(batch_id), None)
    return "\n".join(lines), kb([*undo.inline_keyboard, [HOME_BTN]])


async def start_generation(update: Update, ctx: ContextTypes.DEFAULT_TYPE, cid: str, n: int) -> str | None:
    """Kicks off a background run. Returns an error message, or None if started."""
    user = update.effective_user
    if user.id in running:
        return "⏳ You already have words being added. Wait for that to finish."
    running.add(user.id)
    ctx.application.create_task(
        run_generation(ctx.application, user, update.effective_chat.id, cid, n))
    return None


def working_text(name: str, n: int) -> str:
    return (f"⏳ Adding {n} words to <b>{html.escape(name)}</b>…\n"
            "Takes about a minute. Then you pick which ones to add.")


# ---- Access control -----------------------------------------------------------

async def gate(update: Update) -> str | None:
    """Returns the user's role if they may use the bot, else replies and returns None."""
    user = update.effective_user
    role = await role_of(user.id)
    if role in ("owner", "friend"):
        return role
    if role == "pending":
        text, markup = "⏳ Your access request is waiting for approval.", None
    elif role == "blocked":
        return None  # silently ignore
    else:
        text = ("👋 This bot adds new words to our <b>Imposter</b> game.\n\n"
                "You need the owner's OK to use it. Tap below to ask.")
        markup = kb([[Btn("🙋 Request access", callback_data="req")]])
    if update.callback_query:
        await update.callback_query.answer()
        await update.callback_query.edit_message_text(text, parse_mode="HTML", reply_markup=markup)
    else:
        await update.effective_message.reply_text(text, parse_mode="HTML", reply_markup=markup)
    return None


async def request_access(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    user, query = update.effective_user, update.callback_query
    if await role_of(user.id) in ("owner", "friend", "blocked"):
        await query.answer()
        return
    await asyncio.to_thread(store.set_bot_user, user.id, display_name(user), user.username, "pending")
    forget_role(user.id)
    handle = f" (@{html.escape(user.username)})" if user.username else ""
    await ctx.bot.send_message(
        OWNER, f"🙋 <b>{html.escape(display_name(user))}</b>{handle} wants to add words.",
        parse_mode="HTML",
        reply_markup=kb([[Btn("✅ Allow", callback_data=f"ok:{user.id}"),
                          Btn("⛔ Deny", callback_data=f"no:{user.id}")]]))
    await query.answer("Request sent")
    await query.edit_message_text("✅ Request sent. I'll message you once the owner approves.")


async def decide_access(update: Update, ctx: ContextTypes.DEFAULT_TYPE, kind: str, uid: int) -> None:
    query = update.callback_query
    doc = await asyncio.to_thread(store.get_bot_user, uid) or {}
    name = doc.get("name", str(uid))
    if kind == "ok":
        await asyncio.to_thread(store.set_bot_user, uid, name, doc.get("username"), "friend")
        await set_menu(ctx.application, uid, FRIEND_COMMANDS)
        msg, note = f"✅ {html.escape(name)} can now add words.", (
            "🎉 You're in! Tap /menu to start adding words.")
    elif kind == "no":
        await asyncio.to_thread(store.set_bot_user, uid, name, doc.get("username"), "blocked")
        msg, note = f"⛔ Denied {html.escape(name)}.", None
    else:  # kick
        await asyncio.to_thread(store.delete_bot_user, uid)
        await clear_menu(ctx.application, uid)
        msg, note = f"🗑 Removed {html.escape(name)}.", None
    forget_role(uid)
    await query.answer()
    if kind == "kick":
        text, markup = await friends_screen()
        await query.edit_message_text(msg + "\n\n" + text, parse_mode="HTML", reply_markup=markup)
    else:
        await query.edit_message_text(msg, parse_mode="HTML")
    if note:
        try:
            await ctx.bot.send_message(uid, note)
        except Forbidden:
            pass  # they blocked the bot


# ---- Commands -------------------------------------------------------------------

async def start_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    ctx.user_data.clear()
    role = await gate(update)
    if role:
        text, markup = await home_screen(role, update.effective_user.first_name)
        await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)


async def help_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    if role := await gate(update):
        await update.message.reply_text(help_text(role), parse_mode="HTML",
                                        reply_markup=kb([[HOME_BTN]]))


async def stats_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    if await gate(update):
        await update.message.reply_text(await stats_text(), parse_mode="HTML",
                                        reply_markup=kb([[HOME_BTN]]))


async def add_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    """/add → category buttons; /add movies → size buttons; /add movies 10 → go."""
    role = await gate(update)
    if not role:
        return
    args = list(ctx.args)
    if not args:
        text, markup = await category_screen()
        await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)
        return
    n = None
    if args[-1].isdigit():
        n = max(1, min(max(OWNER_SIZES if role == "owner" else FRIEND_SIZES), int(args.pop())))
    found = await asyncio.to_thread(store.find_category, " ".join(args)) if args else None
    if not found:
        text, markup = await category_screen()
        await update.message.reply_text(
            f"I couldn't find a category called “{html.escape(' '.join(args))}”.\n\n" + text,
            parse_mode="HTML", reply_markup=markup)
        return
    cid, doc = found
    if n is None:
        text, markup = size_screen(cid, doc, role)
        await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)
        return
    error = await start_generation(update, ctx, cid, n)
    await update.message.reply_text(error or working_text(doc.get("name", cid), n), parse_mode="HTML")


async def newcat_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    if not await gate(update):
        return
    name = " ".join(ctx.args).strip()
    if name:
        await got_category_name(update, ctx, name)
        return
    ctx.user_data["awaiting"] = "newcat_name"
    await update.message.reply_text(
        "🆕 <b>New category</b>\nSend me its name, e.g. <i>Bollywood Songs</i>.\n\n/cancel to stop.",
        parse_mode="HTML")


async def cancel_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    ctx.user_data.clear()
    if role := await gate(update):
        text, markup = await home_screen(role, update.effective_user.first_name)
        await update.message.reply_text("Cancelled.\n\n" + text, parse_mode="HTML", reply_markup=markup)


async def friends_cmd(update: Update, _: ContextTypes.DEFAULT_TYPE) -> None:
    text, markup = await friends_screen()
    await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)


async def remove_cmd(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    word = " ".join(ctx.args).strip()
    if not word:
        await update.message.reply_text("Usage: <code>/remove word</code>", parse_mode="HTML")
        return
    hit = await asyncio.to_thread(store.remove_word_anywhere, word)
    await update.message.reply_text(
        f"🗑 Removed it from {', '.join(hit)}." if hit
        else "That isn't an AI-added word (hand-written words live in seed-data.ts).")


# ---- Free text (only used while creating a category) --------------------------

async def on_text(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    role = await gate(update)
    if not role:
        return
    if ctx.user_data.get("awaiting") == "newcat_name":
        await got_category_name(update, ctx, update.message.text.strip())
        return
    text, markup = await home_screen(role, update.effective_user.first_name)
    await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)


async def got_category_name(update: Update, ctx: ContextTypes.DEFAULT_TYPE, name: str) -> None:
    name = " ".join(name.split())
    if not 2 <= len(name) <= 40:
        await update.message.reply_text("Please send a name between 2 and 40 characters.")
        ctx.user_data["awaiting"] = "newcat_name"
        return
    found = await asyncio.to_thread(store.find_category, name)
    if found and store.category_slug(found[1].get("name", "")) == store.category_slug(name):
        cid, doc = found
        ctx.user_data.clear()
        text, markup = size_screen(cid, doc, await role_of(update.effective_user.id))
        await update.message.reply_text(
            f"<b>{html.escape(doc.get('name', cid))}</b> already exists, so let's add words to it.\n\n"
            + text, parse_mode="HTML", reply_markup=markup)
        return
    ctx.user_data.update(awaiting=None, newcat_name=name)
    buttons = [Btn(e, callback_data=f"e:{i}") for i, e in enumerate(EMOJIS)]
    rows = [buttons[i:i + 6] for i in range(0, len(buttons), 6)]
    rows.append([Btn("Skip", callback_data="e:-1")])
    await update.message.reply_text(
        f"Pick an icon for <b>{html.escape(name)}</b>:", parse_mode="HTML", reply_markup=kb(rows))


async def got_emoji(update: Update, ctx: ContextTypes.DEFAULT_TYPE, idx: int) -> None:
    query = update.callback_query
    name = ctx.user_data.pop("newcat_name", None)
    if not name:
        await query.answer("That expired. Start again with /newcat", show_alert=True)
        return
    emoji = EMOJIS[idx] if 0 <= idx < len(EMOJIS) else "✨"
    try:
        cid = await asyncio.to_thread(store.create_ai_category, name, emoji)
    except ValueError:
        await query.answer("That category already exists", show_alert=True)
        return
    await query.answer()
    error = await start_generation(update, ctx, cid, NEW_CATEGORY_WORDS)
    await query.edit_message_text(
        f"✅ Created {emoji} <b>{html.escape(name)}</b>.\n\n"
        + (error or working_text(name, NEW_CATEGORY_WORDS)), parse_mode="HTML")


# ---- Buttons ----------------------------------------------------------------------

async def on_button(update: Update, ctx: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    data = query.data or ""
    if data == "req":
        await request_access(update, ctx)
        return
    role = await gate(update)
    if not role:
        return
    kind, _, arg = data.partition(":")
    owner = role == "owner"

    async def show(text: str, markup: InlineKeyboardMarkup | None = None) -> None:
        await query.answer()
        try:
            await query.edit_message_text(text, parse_mode="HTML", reply_markup=markup)
        except BadRequest as exc:  # "message is not modified" on double taps
            if "not modified" not in str(exc):
                raise

    if kind == "m":
        if arg == "home":
            ctx.user_data.clear()
            await show(*await home_screen(role, update.effective_user.first_name))
        elif arg == "add":
            await show(*await category_screen())
        elif arg == "new":
            ctx.user_data["awaiting"] = "newcat_name"
            await show("🆕 <b>New category</b>\nSend me its name, e.g. <i>Bollywood Songs</i>."
                       "\n\n/cancel to stop.")
        elif arg == "stats":
            await show(await stats_text(), kb([[HOME_BTN]]))
        elif arg == "help":
            await show(help_text(role), kb([[HOME_BTN]]))
        elif arg == "friends" and owner:
            await show(*await friends_screen())
        else:
            await query.answer()

    elif kind == "a":  # category picked → sizes
        doc = await asyncio.to_thread(store.get_category, arg)
        if not doc:
            await query.answer("That category is gone", show_alert=True)
            return
        await show(*size_screen(arg, doc, role))

    elif kind == "g":  # category + size picked → generate
        cid, _, n_str = arg.rpartition(":")
        limit = max(OWNER_SIZES if owner else FRIEND_SIZES)
        n = max(1, min(limit, int(n_str))) if n_str.isdigit() else 10
        doc = await asyncio.to_thread(store.get_category, cid)
        if not doc:
            await query.answer("That category is gone", show_alert=True)
            return
        error = await start_generation(update, ctx, cid, n)
        if error:
            await query.answer(error, show_alert=True)
        else:
            await show(working_text(doc.get("name", cid), n))

    elif kind == "e":
        await got_emoji(update, ctx, int(arg))

    elif kind in ("t", "p", "d"):  # review screen: toggle a word / publish / discard
        batch_id, _, idx = arg.partition(":")
        batch = await asyncio.to_thread(store.get_batch, batch_id)
        if not batch:
            await query.answer("Batch not found", show_alert=True)
            return
        if batch.get("createdBy") != update.effective_user.id:
            await query.answer("Only the person who asked for these words can pick them",
                               show_alert=True)
            return
        if batch.get("status") != "pending":
            await query.answer("Already done")
            return
        if kind == "t" and idx.isdigit():
            i = int(idx)
            dropped = set(batch.get("excluded", []))
            await asyncio.to_thread(store.set_excluded, batch_id, i, i not in dropped)
            batch["excluded"] = list(dropped ^ {i})
            await show(*review_view(batch_id, batch))
        elif kind == "p":
            claimed, added = await asyncio.to_thread(store.publish_batch, batch_id)
            if not claimed:
                await query.answer("Already done")
                return
            category = batch.get("categoryName", "")
            if not added:
                await show("Nothing was added (you dropped every word, or they're already "
                           "in the game).", kb([[HOME_BTN]]))
                return
            await show(*published_view(batch_id, category, added))
            if update.effective_user.id != OWNER:  # owner's copy: count only, no words
                await ctx.bot.send_message(
                    OWNER, notify.batch_text(category, len(added), display_name(update.effective_user)),
                    parse_mode="HTML",
                    reply_markup=InlineKeyboardMarkup.de_json(notify.batch_keyboard(batch_id), ctx.bot))
        elif kind == "d":
            await asyncio.to_thread(store.discard_batch, batch_id)
            await show("🗑 Discarded. Nothing was added to the game.", kb([[HOME_BTN]]))
        else:
            await query.answer()

    elif kind == "u":  # undo a batch
        batch = await asyncio.to_thread(store.get_batch, arg)
        if not batch:
            await query.answer("Batch not found", show_alert=True)
            return
        if not owner and batch.get("createdBy") != update.effective_user.id:
            await query.answer("You can only undo words you added", show_alert=True)
            return
        if batch.get("undone"):
            await query.answer("Already undone")
            await query.edit_message_reply_markup(None)
            return
        removed = await asyncio.to_thread(store.undo_batch, arg)
        by = "" if update.effective_user.id == batch.get("createdBy") else display_name(update.effective_user)
        await show(notify.undone_text(batch.get("categoryName", ""), removed, by), kb([[HOME_BTN]]))

    elif kind == "x" and owner:
        await on_manage(update, ctx, arg, show)

    elif kind in ("ok", "no", "kick") and owner and arg.isdigit():
        await decide_access(update, ctx, kind, int(arg))

    else:
        await query.answer()


# ---- Wiring ----------------------------------------------------------------------

def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)  # don't log the token-bearing URLs
    app = (Application.builder().token(config.env("TELEGRAM_BOT_TOKEN"))
           .post_init(post_init).concurrent_updates(True).build())

    only_owner = filters.User(user_id=OWNER)
    for name, fn in [("start", start_cmd), ("menu", start_cmd), ("help", help_cmd),
                     ("stats", stats_cmd), ("add", add_cmd), ("generate", add_cmd),
                     ("newcat", newcat_cmd), ("cancel", cancel_cmd)]:
        app.add_handler(CommandHandler(name, fn))
    for name, fn in [("friends", friends_cmd), ("remove", remove_cmd), ("manage", manage_cmd)]:
        app.add_handler(CommandHandler(name, fn, filters=only_owner))
    app.add_handler(CallbackQueryHandler(on_button))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND & filters.ChatType.PRIVATE, on_text))

    log.info("Bot running (owner %s)", OWNER)
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
