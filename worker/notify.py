"""Batch messages for Telegram, shared by the daily cron job and the bot.

The bot is only a tool for adding words. The people using it also play the
game, so messages never show the words or hints: just how many were added,
where, by whom, and an Undo button.

Uses the plain Bot HTTP API (no framework) so the cron job can send without the
bot process. Button callback data, handled by bot.py:
  u:<batchId>   undo the whole batch
"""
import html
import os

import httpx

from config import HERE  # noqa: F401  (ensures .env is loaded)

API = "https://api.telegram.org/bot{token}/{method}"


def telegram(method: str, **payload) -> dict | None:
    token, owner = os.getenv("TELEGRAM_BOT_TOKEN"), os.getenv("TELEGRAM_OWNER_ID")
    if not token or not owner:
        return None  # Telegram not configured — generation still works
    payload.setdefault("chat_id", owner)
    resp = httpx.post(API.format(token=token, method=method), json=payload, timeout=30)
    resp.raise_for_status()
    return resp.json()


def batch_text(category: str, count: int, added_by: str = "") -> str:
    plural = "word" if count == 1 else "words"
    lines = [
        f"✅ <b>{count} new {plural} added to {html.escape(category)}</b>",
        "They're live in the game now.",
    ]
    if added_by:
        lines.append(f"Added by {html.escape(added_by)}")
    return "\n".join(lines)


def undone_text(category: str, removed: int, by: str = "") -> str:
    who = f" by {html.escape(by)}" if by else ""
    return f"↩️ <b>Undone{who}.</b> {removed} words removed from {html.escape(category)}."


def batch_keyboard(batch_id: str) -> dict:
    return {"inline_keyboard": [[{"text": "↩️ Undo", "callback_data": f"u:{batch_id}"}]]}


def send_batch(batch_id: str, category: str, words: list[dict], rejected: int = 0,
               added_by: str = "", chat_id: int | str | None = None) -> None:
    payload = {"chat_id": chat_id} if chat_id else {}
    telegram(
        "sendMessage",
        text=batch_text(category, len(words), added_by),
        parse_mode="HTML",
        reply_markup=batch_keyboard(batch_id),
        **payload,
    )


def send_text(text: str, chat_id: int | str | None = None) -> None:
    payload = {"chat_id": chat_id} if chat_id else {}
    telegram("sendMessage", text=text, **payload)
