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
- HINT: 1-3 short parts joined by hyphens, Hinglish welcome. Must NOT contain any
  part of the word itself.
- HINT DIFFICULTY MUST BE MEDIUM: the hint should fit the word AND at least 2-3
  other well-known words in the same category, so it gives the imposter a direction
  without revealing the word. Use broad associations: region, era, role, setting,
  mood, material, a shared trait.
    Too easy (only fits one word, never do this): catchphrases, signature props,
    nicknames, famous numbers/records, character names, literal translations.
    Too hard (doesn't connect to the word): random or far-fetched links.
  Example, category Hindu Mythology, word Kumbhakarna:
    too easy "neend-6-mahine" | medium "rakshas" | too hard "pahad"
  Example, category Games, word Rubik's Cube:
    too easy "rang-milao" | medium "puzzle" | too hard "plastic"
- No profanity, slurs, sexual content, or personal attacks on real people.
- Never repeat or trivially vary a word from the avoid list."""

JUDGE_PROMPT = """You check hint difficulty for a party word game. You get a category,
the words currently in it, and some hints. For each hint, list EVERY word the hint
could reasonably describe, i.e. that a player hearing only the hint would consider:
- matching words from the list, spelled exactly as given, AND
- other well-known words that belong in this category but aren't listed yet.
List up to 8. Be honest: a hint that only really points to one thing gets one word."""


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


JUDGE_SCHEMA = {
    "type": "object",
    "properties": {
        "results": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "integer"},
                    "fits": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["id", "fits"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["results"],
    "additionalProperties": False,
}


def _parse_json(text: str) -> dict:
    """Pulls the JSON object out of model text, tolerating ```json fences and the
    <think>…</think> blocks reasoning models (e.g. on E2E Blaze) put first."""
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        raise ValueError(f"No JSON object in model output: {text[:200]!r}")
    return json.loads(match.group(0))


# ---- Backends: (system, prompt, schema) -> raw text ------------------------

def _openai_compat(system: str, prompt: str, schema: dict) -> str:
    url = config.env("AI_BASE_URL").rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {config.env('AI_API_KEY')}"}
    if config.env("AI_MODEL") == "auto":
        headers["x-model"] = "auto"  # E2E Blaze's model router
    body = {
        "model": config.env("AI_MODEL"),
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 1.0,
    }
    resp = httpx.post(url, headers=headers, json=body, timeout=180)
    if resp.status_code == 400 and "response_format" in resp.text:
        # Provider without JSON mode — retry without it; the prompt asks for JSON.
        body.pop("response_format")
        resp = httpx.post(url, headers=headers, json=body, timeout=180)
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"]


def _anthropic(system: str, prompt: str, schema: dict) -> str:
    import anthropic

    client = anthropic.Anthropic(api_key=config.env("AI_API_KEY"))
    response = client.beta.messages.create(
        model=config.env("AI_MODEL", "claude-opus-5-5"),
        max_tokens=16000,
        # On a safety decline, re-run on Anthropic's recommended fallback model.
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        system=system,
        output_config={
            "effort": "medium",
            "format": {"type": "json_schema", "schema": schema},
        },
        messages=[{"role": "user", "content": prompt}],
    )
    if response.stop_reason == "refusal":
        raise RuntimeError("Model declined this request")
    return next(b.text for b in response.content if b.type == "text")


def _mock(system: str, prompt: str, schema: dict) -> str:
    """Fake output for testing the whole pipeline for free."""
    if schema is JUDGE_SCHEMA:
        # Pretend hint #0 is too easy (fits only itself); others fit 3 words.
        ids = [int(i) for i in re.findall(r"^(\d+)\. ", prompt, re.M)]
        words = json.loads(re.search(r"Words: (\[.*\])", prompt).group(1))
        targets = dict(zip(ids, words[-len(ids):]))  # new words are listed last
        return json.dumps({"results": [
            {"id": i, "fits": [targets[i]] if i == 0 else [targets[i]] + words[:2]} for i in ids
        ]})
    n = int(re.search(r"Give (\d+) NEW", prompt).group(1))
    first_existing = re.search(r"do not reuse\): ([^,\n]+)", prompt)

    def fake_word() -> str:
        return "Zz" + "".join(random.choices("bcdfghjklmnpqrstvwxyz", k=8))

    entries = [{"word": fake_word(), "hint": f"sample-{i}"} for i in range(n)]
    entries.append({"word": "Giveaway Test", "hint": "giveaway"})  # hint gives away the word
    if first_existing:
        entries.append({"word": first_existing.group(1).strip(), "hint": "dupe"})  # duplicate
    return json.dumps({"entries": entries})


BACKENDS = {"openai_compat": _openai_compat, "anthropic": _anthropic, "mock": _mock}


def _call(system: str, prompt: str, schema: dict) -> dict:
    backend = BACKENDS.get(config.AI_PROVIDER)
    if backend is None:
        raise RuntimeError(f"Unknown AI_PROVIDER {config.AI_PROVIDER!r}; use one of {list(BACKENDS)}")
    return _parse_json(backend(system, prompt, schema))


def generate_entries(category: str, examples: list[dict], avoid: list[str], n: int) -> list[dict]:
    data = _call(SYSTEM_PROMPT, build_prompt(category, examples, avoid, n), ENTRIES_SCHEMA)
    entries = data.get("entries", [])
    return [e for e in entries if isinstance(e, dict)] if isinstance(entries, list) else []


MIN_FITS = 3  # medium = the hint fits its own word plus at least 2 others


def judge_difficulty(category: str, all_words: list[str], entries: list[dict]) -> dict[str, str]:
    """Second opinion on hint difficulty. Returns {word: reason} for hints to reject.

    A judge model sees the whole category and, per hint, lists every word it could
    fit. Fits only its own word -> too easy; doesn't fit its own word -> too hard.
    """
    if not entries:
        return {}
    lines = "\n".join(f'{i}. "{e["hint"]}"' for i, e in enumerate(entries))
    prompt = (
        f"Category: {category}\nWords: {json.dumps(all_words, ensure_ascii=False)}\n\n"
        f"Hints:\n{lines}\n\n"
        'Respond with only JSON: '
        '{"results": [{"id": 0, "fits": ["word", ...]}]}'
    )
    results = {r.get("id"): r.get("fits", []) for r in _call(JUDGE_PROMPT, prompt, JUDGE_SCHEMA).get("results", [])}
    verdicts = {}
    for i, e in enumerate(entries):
        fits = {f.strip().lower() for f in results.get(i, [])}
        if i not in results:
            continue  # judge skipped it — keep rather than guess
        if e["word"].lower() not in fits:
            verdicts[e["word"]] = "hint too hard (doesn't point to the word)"
        elif len(fits) < MIN_FITS:
            verdicts[e["word"]] = f"hint too easy (fits only {len(fits)} word{'s' if len(fits) > 1 else ''})"
    return verdicts
