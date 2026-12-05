"""The only provider-specific file: turns a category into candidate words.

    generate_entries(category_name, examples, avoid, n) -> [{"word", "hint"}, ...]

AI_PROVIDER picks the backend (see .env.example). Output is NOT trusted here —
validate.py checks every entry before anything is saved.
"""
import json
import random
import re

import httpx

import config

SYSTEM_PROMPT = """You write content for "Imposter", an Indian party word game.
Everyone except the imposter sees a secret WORD from a category. The imposter only
sees a HINT and must bluff. So:
- WORD: well known to Indian college students / young adults (Bollywood, cricket,
  internet culture, global pop culture, everyday life). Specific and guessable.
- HINT: 1-3 short parts joined by hyphens, Hinglish welcome (e.g. "neend-6-mahine",
  "seeti", "rang-milao"). Vague enough to bluff with, related enough to help.
  Must NOT contain any part of the word itself.
- No profanity, slurs, sexual content, or personal attacks on real people.
- Never repeat or trivially vary a word from the avoid list."""


def build_prompt(category: str, examples: list[dict], avoid: list[str], n: int) -> str:
    sample = "\n".join(f'- {e["word"]} -> {e["hint"]}' for e in examples)
    return (
        f"Category: {category}\n\n"
        f"Style examples (word -> hint):\n{sample}\n\n"
        f"Avoid list (already in the game, do not reuse): {', '.join(avoid)}\n\n"
        f"Give {n} NEW entries for this category. Respond with only JSON: "
        '{"entries": [{"word": "...", "hint": "..."}]}'
    )


ENTRIES_SCHEMA = {
    "type": "object",
    "properties": {
        "entries": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"word": {"type": "string"}, "hint": {"type": "string"}},
                "required": ["word", "hint"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["entries"],
    "additionalProperties": False,
}


def _parse_entries(text: str) -> list[dict]:
    """Pulls {"entries": [...]} out of model text, tolerating ```json fences."""
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        raise ValueError(f"No JSON object in model output: {text[:200]!r}")
    data = json.loads(match.group(0))
    entries = data.get("entries", [])
    if not isinstance(entries, list):
        raise ValueError("'entries' is not a list")
    return [e for e in entries if isinstance(e, dict)]


# ---- Backends ---------------------------------------------------------------

def _openai_compat(prompt: str) -> list[dict]:
    url = config.env("AI_BASE_URL").rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {config.env('AI_API_KEY')}"}
    body = {
        "model": config.env("AI_MODEL"),
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 1.0,
    }
    resp = httpx.post(url, headers=headers, json=body, timeout=120)
    if resp.status_code == 400 and "response_format" in resp.text:
        # Provider without JSON mode — retry without it; the prompt asks for JSON.
        body.pop("response_format")
        resp = httpx.post(url, headers=headers, json=body, timeout=120)
    resp.raise_for_status()
    return _parse_entries(resp.json()["choices"][0]["message"]["content"])


def _anthropic(prompt: str) -> list[dict]:
    import anthropic

    client = anthropic.Anthropic(api_key=config.env("AI_API_KEY"))
    response = client.beta.messages.create(
        model=config.env("AI_MODEL", "claude-opus-5-5"),
        max_tokens=16000,
        # On a safety decline, re-run on Anthropic's recommended fallback model.
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        system=SYSTEM_PROMPT,
        output_config={
            "effort": "medium",
            "format": {"type": "json_schema", "schema": ENTRIES_SCHEMA},
        },
        messages=[{"role": "user", "content": prompt}],
    )
    if response.stop_reason == "refusal":
        raise RuntimeError("Model declined to generate this batch")
    text = next(b.text for b in response.content if b.type == "text")
    return _parse_entries(text)


def _mock(prompt: str) -> list[dict]:
    """Deterministic-ish fake output for testing the pipeline for free."""
    n = int(re.search(r"Give (\d+) NEW", prompt).group(1))
    first_existing = re.search(r"do not reuse\): ([^,\n]+)", prompt)
    def fake_word() -> str:
        return "Zz" + "".join(random.choices("bcdfghjklmnpqrstvwxyz", k=8))

    good = [{"word": fake_word(), "hint": f"sample-{i}"} for i in range(n)]
    bad = [{"word": "Giveaway Test", "hint": "giveaway"}]  # hint gives away the word
    if first_existing:
        bad.append({"word": first_existing.group(1).strip(), "hint": "dupe"})  # duplicate
    return good + bad


BACKENDS = {"openai_compat": _openai_compat, "anthropic": _anthropic, "mock": _mock}


def generate_entries(category: str, examples: list[dict], avoid: list[str], n: int) -> list[dict]:
    backend = BACKENDS.get(config.AI_PROVIDER)
    if backend is None:
        raise RuntimeError(f"Unknown AI_PROVIDER {config.AI_PROVIDER!r}; use one of {list(BACKENDS)}")
    return backend(build_prompt(category, examples, avoid, n))
