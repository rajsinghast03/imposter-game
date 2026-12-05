"""Quality gate for AI-generated words. Anything that fails is dropped with a reason.

Mirrors the checks in src/lib/seedCategories.ts, plus fuzzy duplicate detection
because an AI happily returns "Dhoni" when "MS Dhoni" already exists.
"""
import re
import unicodedata

from rapidfuzz import fuzz

MAX_WORD_LEN = 40
MAX_HINT_LEN = 25
MAX_HINT_TOKENS = 3

# Whole-token matches only. Keep the game party-friendly.
BLOCKLIST = {
    "fuck", "fucking", "shit", "bitch", "bastard", "slut", "whore", "dick", "pussy",
    "chutiya", "chutiye", "madarchod", "behenchod", "bhenchod", "bhosdi", "bhosdike",
    "gandu", "randi", "lund", "loda", "lavda", "chod", "harami", "kutta", "kutiya",
}


def normalize(text: str) -> str:
    """'Rubik's  Cube!' -> 'rubiks cube' (lowercase, no accents/punctuation)."""
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[^a-z0-9\s-]", "", text.lower())
    return re.sub(r"[\s-]+", " ", text).strip()


def tokens(text: str) -> set[str]:
    return set(normalize(text).split())


def is_near_duplicate(word: str, existing_norm: list[str]) -> str | None:
    """Returns the existing word it collides with, if any."""
    w = normalize(word)
    w_tokens = set(w.split())
    for other in existing_norm:
        if w == other or fuzz.ratio(w, other) >= 90:
            return other
        # "dhoni" vs "ms dhoni": one is a subset of the other and makes up most of
        # it. ("dark" vs "the dark knight" is a different thing, so it passes.)
        o_tokens = set(other.split())
        small, big = sorted((w_tokens, o_tokens), key=lambda t: len("".join(t)))
        small_len, big_len = len("".join(small)), len("".join(big))
        if small_len >= 4 and small <= big and small_len / big_len >= 0.5:
            return other
    return None


def check_entry(word: str, hint: str) -> str | None:
    """Returns a rejection reason, or None if the entry is fine on its own."""
    word, hint = word.strip(), hint.strip()
    if not word:
        return "empty word"
    if not hint:
        return "empty hint"
    if len(word) > MAX_WORD_LEN:
        return f"word longer than {MAX_WORD_LEN}"
    if len(hint) > MAX_HINT_LEN:
        return f"hint longer than {MAX_HINT_LEN}"
    if len(normalize(hint).split()) > MAX_HINT_TOKENS:
        return f"hint has more than {MAX_HINT_TOKENS} parts"
    if (tokens(word) | tokens(hint)) & BLOCKLIST:
        return "blocked word"
    word_parts = {t for t in tokens(word) if len(t) >= 3}
    if normalize(hint) == normalize(word) or word_parts & tokens(hint):
        return "hint gives away the word"
    return None


def filter_entries(
    candidates: list[dict], existing_words: list[str]
) -> tuple[list[dict], list[tuple[str, str]]]:
    """Validates candidates against each other and the category's existing words.

    Returns (accepted, rejected) where rejected is [(word, reason)].
    """
    seen = [normalize(w) for w in existing_words]
    accepted: list[dict] = []
    rejected: list[tuple[str, str]] = []
    for c in candidates:
        word = str(c.get("word", "")).strip()
        hint = str(c.get("hint", "")).strip()
        reason = check_entry(word, hint)
        if reason is None:
            dup = is_near_duplicate(word, seen)
            if dup:
                reason = f"duplicate of '{dup}'"
        if reason:
            rejected.append((word or "?", reason))
            continue
        accepted.append({"word": word, "hint": hint})
        seen.append(normalize(word))
    return accepted, rejected
