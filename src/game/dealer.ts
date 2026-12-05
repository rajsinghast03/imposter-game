import type { Category, PlayerRole } from './types';

// Uniform random integer in [0, max) from the crypto RNG. Rejection sampling
// avoids modulo bias, so every value is exactly equally likely.
function cryptoRandInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const arr = new Uint32Array(1);
  do {
    crypto.getRandomValues(arr);
  } while (arr[0] >= limit);
  return arr[0] % max;
}

// Pure random pick: `count` distinct player indices out of `n`, every player
// equally likely every round. No memory of previous rounds, so the same person
// can be imposter again (partial Fisher-Yates shuffle).
export function randomPickIndices(n: number, count: number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  const k = Math.min(count, n);
  for (let i = 0; i < k; i++) {
    const j = i + cryptoRandInt(n - i);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, k);
}

// ---- No-repeat memory ----------------------------------------------------
// Pure random picks repeat fast (35 words → ~50% chance of a repeat within 7
// rounds). So this device remembers which words it has dealt per category and
// only deals unseen ones; once a category is exhausted, its memory resets.
const SEEN_KEY = 'imposter_seen_words';
type SeenMap = Record<string, string[]>;

function loadSeen(): SeenMap {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as SeenMap) : {};
  } catch {
    return {};
  }
}

function saveSeen(seen: SeenMap): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    // storage blocked — fall back to plain random next time
  }
}

/** Picks an entry index this device hasn't dealt yet for this category, and records it. */
export function pickUnseenEntryIndex(category: Category): number {
  const seen = loadSeen();
  const key = category.id || category.name;
  const seenWords = new Set(seen[key] ?? []);

  let candidates = category.entries
    .map((e, i) => ({ word: e.word, i }))
    .filter((c) => !seenWords.has(c.word));
  if (candidates.length === 0) {
    // Whole category played — start a fresh cycle, but don't open it with the
    // word that just closed the previous one.
    const last = seen[key]?.[seen[key].length - 1];
    seenWords.clear();
    candidates = category.entries.map((e, i) => ({ word: e.word, i }));
    if (candidates.length > 1) candidates = candidates.filter((c) => c.word !== last);
  }

  const pick = candidates[cryptoRandInt(candidates.length)];
  seenWords.add(pick.word);
  // Drop words no longer in the category so the list doesn't grow forever.
  const current = new Set(category.entries.map((e) => e.word));
  seen[key] = [...seenWords].filter((w) => current.has(w));
  saveSeen(seen);
  return pick.i;
}
// ---------------------------------------------------------------------------

export interface DealResult {
  roles: PlayerRole[];
  secretWord: string;
  secretHint: string;
}

export function deal(
  playerNames: string[],
  category: Category,
  imposterCount: number,
  imposterSeesCategory: boolean,
  imposterSeesHint: boolean,
  impostersSeeEachOther: boolean,
): DealResult {
  const entryIndex = pickUnseenEntryIndex(category);
  const entry = category.entries[entryIndex];

  // Fallback hint: another word from same category
  const fallbackHint =
    entry.hint ||
    category.entries.find((_, i) => i !== entryIndex)?.word ||
    '';
  const effectiveHint = entry.hint || fallbackHint;

  // Pick imposters uniformly at random among all players.
  const imposterIndices = new Set(randomPickIndices(playerNames.length, imposterCount));
  const imposterNames = [...imposterIndices].map((i) => playerNames[i]);

  const roles: PlayerRole[] = playerNames.map((_, i) => {
    if (!imposterIndices.has(i)) {
      return {
        playerIndex: i,
        role: 'civilian',
        word: entry.word,
        categoryName: category.name,
      };
    }

    const coImposterNames = impostersSeeEachOther
      ? imposterNames.filter((n) => n !== playerNames[i])
      : undefined;

    return {
      playerIndex: i,
      role: 'imposter',
      categoryName: imposterSeesCategory ? category.name : undefined,
      hint: imposterSeesHint ? effectiveHint : undefined,
      coImposterNames,
    };
  });

  return { roles, secretWord: entry.word, secretHint: effectiveHint };
}
