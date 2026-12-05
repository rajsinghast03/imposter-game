"""Sends batch summaries to the owner on Telegram.

Uses the plain Bot HTTP API (no bot framework) so the cron job can notify
without the bot process. Buttons carry callback data that bot.py handles:
  u:<batchId>          undo the whole batch
  r:<batchId>:<index>  remove one word from the batch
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


def batch_keyboard(batch_id: str, words: list[dict]) -> dict:
    rows = [[{"text": "↩️ Undo whole batch", "callback_data": f"u:{batch_id}"}]]
    buttons = [
        {"text": f"❌ {w['word'][:28]}", "callback_data": f"r:{batch_id}:{i}"}
        for i, w in enumerate(words)
    ]
    rows += [buttons[i:i + 2] for i in range(0, len(buttons), 2)]
    return {"inline_keyboard": rows}


def format_batch(category_name: str, words: list[dict], rejected: list[tuple[str, str]]) -> str:
    lines = [f"🆕 <b>{len(words)} new words</b> in <b>{html.escape(category_name)}</b>"]
    lines += [f"• {html.escape(w['word'])} — <i>{html.escape(w['hint'])}</i>" for w in words]
    if rejected:
        lines.append(f"\n<i>Rejected {len(rejected)} (dupes/quality)</i>")
    return "\n".join(lines)


def send_batch(batch_id: str, category_name: str, words: list[dict],
               rejected: list[tuple[str, str]]) -> None:
    telegram(
        "sendMessage",
        text=format_batch(category_name, words, rejected),
        parse_mode="HTML",
        reply_markup=batch_keyboard(batch_id, words),
    )


def send_text(text: str) -> None:
    telegram("sendMessage", text=text)
