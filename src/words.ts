// Pure rules for the fill-in-the-blank sentence. Kept free of React so they can be tested directly.

export const SEED = ["Today", "the", "smiley", "feels"];
export const MAX_WORDS = 24; // words a visitor can add before the sentence is full
export const MAX_LENGTH = 24; // characters in one word
export const STORAGE_KEY = "changeme.blank.v1";

export type Check = { ok: true; word: string } | { ok: false; error: string };

// One word: letters (any script), digits, and inner apostrophes or hyphens. Edge punctuation such
// as a closing full stop is allowed so a visitor can end the sentence.
const WORD = /^[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*[.!?,]?$/u;

export function checkWord(raw: string): Check {
  const word = raw.trim();
  if (word.length === 0) return { ok: false, error: "Type one word to fill the blank." };
  if (/\s/.test(word)) return { ok: false, error: "Use one word, with no spaces." };
  if ([...word].length > MAX_LENGTH) return { ok: false, error: `Use a word of ${MAX_LENGTH} characters or fewer.` };
  if (!WORD.test(word)) return { ok: false, error: "Use letters or numbers, like “sunny”." };
  return { ok: true, word };
}

export function loadWords(storage: Pick<Storage, "getItem"> | null): string[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((w): w is string => typeof w === "string")
      .filter((w) => checkWord(w).ok)
      .slice(0, MAX_WORDS);
  } catch {
    return [];
  }
}

export function saveWords(storage: Pick<Storage, "setItem"> | null, words: string[]): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(words));
  } catch {
    // Storage can be blocked inside a sandboxed iframe; the sentence still works for this visit.
  }
}

export function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// True only when a write actually succeeds: some sandboxes expose localStorage but refuse writes.
export function canKeepWords(storage: Pick<Storage, "setItem" | "removeItem"> | null): boolean {
  if (!storage) return false;
  try {
    const probe = `${STORAGE_KEY}.probe`;
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}
