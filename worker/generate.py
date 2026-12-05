"""Generate new words and publish them. Used by the bot; also runnable by hand.

    python generate.py                      # every category, WORDS_PER_CATEGORY each
    python generate.py --category movies    # one category
    python generate.py --n 5 --dry-run      # show what would be added, write nothing
"""
import argparse
import logging
import random

import ai
import config
import notify
import store
import validate

log = logging.getLogger("generate")

EXTRA_FACTOR = 2  # ask for 2x what we need; validation + difficulty judge reject some


def generate_for(category_id: str, doc: dict, n: int, dry_run: bool = False,
                 send: bool = True, created_by: int | None = None,
                 created_by_name: str = "", chat_id: int | None = None,
                 review: bool = False) -> dict:
    """Runs one batch for one category. Returns a small report dict.

    review=True (the bot): save the words as a pending batch for the adder to
    pick from; nothing goes live until they tap Add. review=False: publish now.

    created_by/created_by_name: Telegram user who asked (None = run from the command line).
    chat_id: where to send the batch message (None = the owner).
    """
    name = doc.get("name", category_id)
    existing = doc.get("entries", []) + doc.get("aiEntries", [])
    words = [e["word"] for e in existing]
    examples = random.sample(existing, min(15, len(existing)))

    candidates = ai.generate_entries(name, examples, words, n * EXTRA_FACTOR)
    accepted, rejected = validate.filter_entries(candidates, words)

    # Difficulty: drop hints that only fit their own word (too easy) or don't fit it.
    verdicts = ai.judge_difficulty(name, words + [e["word"] for e in accepted], accepted)
    rejected += list(verdicts.items())
    accepted = [e for e in accepted if e["word"] not in verdicts][:n]
    for word, reason in rejected:
        log.info("  rejected %-30s %s", word, reason)

    report = {"category": name, "accepted": accepted, "rejected": rejected, "batch": None}
    if dry_run or not accepted:
        return report

    if review:
        report["batch"] = store.create_pending_batch(category_id, accepted, created_by, created_by_name)
        return report

    batch_id, added = store.append_entries(category_id, accepted, created_by, created_by_name)
    report["batch"], report["accepted"] = batch_id, added
    if send and added:
        notify.send_batch(batch_id, name, added, len(rejected),
                          added_by=created_by_name, chat_id=chat_id)
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--category", help="category id or name (default: all)")
    parser.add_argument("--n", type=int, default=config.WORDS_PER_CATEGORY)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)  # its URLs contain the bot token

    if args.category:
        found = store.find_category(args.category)
        if not found:
            raise SystemExit(f"No category matching {args.category!r}")
        targets = dict([found])
    else:
        targets = store.list_categories()

    failures = []
    for cid, doc in targets.items():
        try:
            r = generate_for(cid, doc, args.n, dry_run=args.dry_run)
            verb = "would add" if args.dry_run else "added"
            log.info("%s: %s %d, rejected %d", r["category"], verb, len(r["accepted"]), len(r["rejected"]))
            if args.dry_run:
                for e in r["accepted"]:
                    log.info("  + %-30s %s", e["word"], e["hint"])
        except Exception as exc:  # one bad category shouldn't stop the rest
            log.exception("%s failed", cid)
            failures.append(f"{cid}: {exc}")

    if failures and not args.dry_run:
        notify.send_text("⚠️ Word generation errors:\n" + "\n".join(failures)[:3500])


if __name__ == "__main__":
    main()
