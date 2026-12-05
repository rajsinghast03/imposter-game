"""Python twin of categorySlug() in src/game/seed-data.ts — keep them identical,
so a category created by the bot gets the same id the game would compute."""
import re
import unicodedata


def category_slug(name: str) -> str:
    text = unicodedata.normalize("NFKD", name.lower())
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")
