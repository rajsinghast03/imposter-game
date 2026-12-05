"""All Firestore reads/writes for the worker.

Data layout (see the game's src/lib/categoriesRepo.ts, which reads it):
  categories/{id}         name, emoji, locale, isOfficial, entries[] (hand-written),
                          aiEntries[] (ours: {word, hint, addedAt, batchId}),
                          source='ai' on categories the bot created
  wordBatches/{batchId}   categoryId, categoryName, words[], createdAt, undone,
                          createdBy (Telegram id, None = command line), createdByName,
                          status: 'pending' (waiting for the adder to pick words;
                          excluded[] = indexes they dropped) -> 'published' | 'discarded'
  botUsers/{telegramId}   name, username, role ('friend' | 'pending' | 'blocked')
"""
import secrets
from datetime import datetime, timezone

from firebase_admin import firestore

import config
from seed_slug import category_slug


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def all_words(doc: dict) -> list[str]:
    return [e["word"] for e in doc.get("entries", [])] + [
        e["word"] for e in doc.get("aiEntries", [])
    ]


def list_categories() -> dict[str, dict]:
    return {d.id: d.to_dict() for d in config.db().collection("categories").stream()}


def get_category(category_id: str) -> dict | None:
    snap = config.db().collection("categories").document(category_id).get()
    return snap.to_dict() if snap.exists else None


def find_category(query: str) -> tuple[str, dict] | None:
    """Matches an id ('movies') or a name ('Movies', 'world monuments')."""
    cats = list_categories()
    q = category_slug(query)
    if q in cats:
        return q, cats[q]
    for cid, doc in cats.items():
        if category_slug(doc.get("name", "")) == q or cid.startswith(q):
            return cid, doc
    return None


def append_entries(category_id: str, entries: list[dict],
                   created_by: int | None = None, created_by_name: str = "",
                   batch_id: str | None = None) -> tuple[str, list[dict]]:
    """Appends entries to aiEntries in a transaction and records a batch.

    Re-checks duplicates inside the transaction (another run may have added
    words meanwhile) and caps aiEntries at MAX_AI_ENTRIES, dropping the oldest.
    Returns (batch_id, entries_actually_added).
    """
    db = config.db()
    ref = db.collection("categories").document(category_id)
    batch_id = batch_id or secrets.token_hex(4)
    added: list[dict] = []

    @firestore.transactional
    def txn(transaction):
        added.clear()  # Firestore may retry the function on contention
        snap = ref.get(transaction=transaction)
        doc = snap.to_dict() or {}
        taken = {w.lower() for w in all_words(doc)}
        fresh = [
            {**e, "addedAt": _now(), "batchId": batch_id}
            for e in entries
            if e["word"].lower() not in taken
        ]
        ai_entries = (doc.get("aiEntries", []) + fresh)[-config.MAX_AI_ENTRIES:]
        transaction.update(ref, {"aiEntries": ai_entries})
        added.extend(fresh)

    txn(db.transaction())
    if added:
        db.collection("wordBatches").document(batch_id).set({
            "categoryId": category_id,
            "categoryName": (get_category(category_id) or {}).get("name", category_id),
            "words": [{"word": e["word"], "hint": e["hint"]} for e in added],
            "createdAt": _now(),
            "undone": False,
            "createdBy": created_by,  # Telegram user id; None when run from the command line
            "createdByName": created_by_name,
            "status": "published",
        })
    return batch_id, added


# ---- Review flow: generate -> pending batch -> adder picks words -> publish ----

def create_pending_batch(category_id: str, entries: list[dict],
                         created_by: int | None, created_by_name: str) -> str:
    """Saves generated words for review. Nothing is in the game yet."""
    batch_id = secrets.token_hex(4)
    config.db().collection("wordBatches").document(batch_id).set({
        "categoryId": category_id,
        "categoryName": (get_category(category_id) or {}).get("name", category_id),
        "words": [{"word": e["word"], "hint": e["hint"]} for e in entries],
        "createdAt": _now(),
        "undone": False,
        "createdBy": created_by,
        "createdByName": created_by_name,
        "status": "pending",
        "excluded": [],
    })
    return batch_id


def set_excluded(batch_id: str, index: int, excluded: bool) -> None:
    op = firestore.ArrayUnion if excluded else firestore.ArrayRemove
    config.db().collection("wordBatches").document(batch_id).update({"excluded": op([index])})


def _claim_pending(batch_id: str, new_status: str) -> dict | None:
    """Atomically moves a pending batch to new_status. Returns the batch, or None
    if it wasn't pending (already published/discarded, e.g. a double tap)."""
    db = config.db()
    ref = db.collection("wordBatches").document(batch_id)

    @firestore.transactional
    def txn(transaction):
        snap = ref.get(transaction=transaction)
        if not snap.exists or snap.to_dict().get("status") != "pending":
            return None
        transaction.update(ref, {"status": new_status})
        return snap.to_dict()

    return txn(db.transaction())


def publish_batch(batch_id: str) -> tuple[dict | None, list[dict]]:
    """Adds the words the adder kept to the game. Returns (batch, words added)."""
    batch = _claim_pending(batch_id, "publishing")
    if not batch:
        return None, []
    dropped = set(batch.get("excluded", []))
    chosen = [w for i, w in enumerate(batch["words"]) if i not in dropped]
    added: list[dict] = []
    if chosen:
        _, added = append_entries(batch["categoryId"], chosen, batch.get("createdBy"),
                                  batch.get("createdByName", ""), batch_id=batch_id)
    if not added:
        config.db().collection("wordBatches").document(batch_id).update({"status": "discarded"})
    return batch, added


def discard_batch(batch_id: str) -> bool:
    return _claim_pending(batch_id, "discarded") is not None


def remove_words(category_id: str, words: set[str]) -> int:
    """Removes AI words (case-insensitive) from one category. Hand-written words are untouched."""
    db = config.db()
    ref = db.collection("categories").document(category_id)
    lowered = {w.lower() for w in words}
    removed = 0

    @firestore.transactional
    def txn(transaction):
        nonlocal removed
        doc = ref.get(transaction=transaction).to_dict() or {}
        before = doc.get("aiEntries", [])
        after = [e for e in before if e["word"].lower() not in lowered]
        removed = len(before) - len(after)
        if removed:
            transaction.update(ref, {"aiEntries": after})

    txn(db.transaction())
    return removed


def remove_word_anywhere(word: str) -> list[str]:
    """Removes an AI word from every category it appears in. Returns category ids."""
    hit = []
    for cid, doc in list_categories().items():
        if any(e["word"].lower() == word.lower() for e in doc.get("aiEntries", [])):
            remove_words(cid, {word})
            hit.append(cid)
    return hit


def get_batch(batch_id: str) -> dict | None:
    snap = config.db().collection("wordBatches").document(batch_id).get()
    return snap.to_dict() if snap.exists else None


def undo_batch(batch_id: str) -> int:
    batch = get_batch(batch_id)
    if not batch or batch.get("undone"):
        return 0
    n = remove_words(batch["categoryId"], {w["word"] for w in batch["words"]})
    config.db().collection("wordBatches").document(batch_id).update({"undone": True})
    return n


def create_ai_category(name: str, emoji: str) -> str:
    """Creates an empty AI-owned category (the seed script never deletes these)."""
    cid = category_slug(name)
    ref = config.db().collection("categories").document(cid)
    if ref.get().exists:
        raise ValueError(f"Category '{cid}' already exists")
    ref.set({
        "name": name,
        "emoji": emoji,
        "locale": "global",
        "isOfficial": True,
        "source": "ai",
        "entries": [],
        "aiEntries": [],
        "createdAt": _now(),
    })
    return cid


# ---- Owner's Manage screen: delete anything ------------------------------------
# Note: hand-written words/categories come from src/game/seed-data.ts, so running
# `npm run seed` again would bring deleted ones back.

def delete_words(category_id: str, words: set[str]) -> int:
    """Deletes words (case-insensitive) from both entries and aiEntries."""
    db = config.db()
    ref = db.collection("categories").document(category_id)
    lowered = {w.lower() for w in words}
    removed = 0

    @firestore.transactional
    def txn(transaction):
        nonlocal removed
        doc = ref.get(transaction=transaction).to_dict() or {}
        hand = [e for e in doc.get("entries", []) if e["word"].lower() not in lowered]
        ai_ = [e for e in doc.get("aiEntries", []) if e["word"].lower() not in lowered]
        removed = len(doc.get("entries", [])) + len(doc.get("aiEntries", [])) - len(hand) - len(ai_)
        if removed:
            transaction.update(ref, {"entries": hand, "aiEntries": ai_})

    txn(db.transaction())
    return removed


def clear_words(category_id: str, ai_only: bool) -> int:
    """Empties aiEntries (ai_only) or both lists. Returns how many were deleted."""
    ref = config.db().collection("categories").document(category_id)
    doc = ref.get().to_dict() or {}
    n = len(doc.get("aiEntries", [])) + (0 if ai_only else len(doc.get("entries", [])))
    ref.update({"aiEntries": []} if ai_only else {"aiEntries": [], "entries": []})
    return n


def delete_category(category_id: str) -> None:
    config.db().collection("categories").document(category_id).delete()


# ---- Bot users (friends) -----------------------------------------------------
# botUsers/{telegramId}: name, username, role ('friend' | 'pending' | 'blocked'), at.
# The owner comes from TELEGRAM_OWNER_ID and is never stored here.

def get_bot_user(user_id: int) -> dict | None:
    snap = config.db().collection("botUsers").document(str(user_id)).get()
    return snap.to_dict() if snap.exists else None


def set_bot_user(user_id: int, name: str, username: str | None, role: str) -> None:
    config.db().collection("botUsers").document(str(user_id)).set(
        {"name": name, "username": username or "", "role": role, "at": _now()}, merge=True
    )


def list_bot_users(role: str | None = None) -> dict[int, dict]:
    users = {int(d.id): d.to_dict() for d in config.db().collection("botUsers").stream()}
    return {uid: u for uid, u in users.items() if role is None or u.get("role") == role}


def delete_bot_user(user_id: int) -> None:
    config.db().collection("botUsers").document(str(user_id)).delete()


