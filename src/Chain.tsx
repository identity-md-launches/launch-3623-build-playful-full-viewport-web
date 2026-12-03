import { useEffect, useId, useRef, useState } from "react";
import { MAX_LENGTH, MAX_WORDS, SEED, canKeepWords, checkWord, loadWords, safeStorage, saveWords } from "./words";

type Props = { words: string[]; onChange: (words: string[]) => void };

// The sentence with a blank at its end. Each added word joins the sentence and a fresh blank
// appears after it, leaving room for the next person on this device.
export function Chain({ words, onChange }: Props) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const ids = { input: useId(), hint: useId(), error: useId() };
  const full = words.length >= MAX_WORDS;
  // Inside a sandboxed iframe without allow-same-origin, storage throws; say so instead of promising.
  const [kept] = useState(() => canKeepWords(safeStorage()));

  // No <form> submission: a sandbox without allow-forms blocks it before any submit event fires.
  const add = () => {
    const result = checkWord(draft);
    if (!result.ok) {
      setError(result.error);
      input.current?.focus();
      return;
    }
    onChange([...words, result.word]);
    setDraft("");
    setError(null);
    setStatus(`Added “${result.word}”. The blank is ready for the next person.`);
    input.current?.focus();
  };

  const removeLast = () => {
    const last = words[words.length - 1];
    onChange(words.slice(0, -1));
    setStatus(`Removed “${last}”.`);
    input.current?.focus();
  };

  const startOver = () => {
    onChange([]);
    setStatus("New sentence started.");
    window.requestAnimationFrame(() => input.current?.focus());
  };

  return (
    <section className="chain" aria-labelledby="chain-title">
      <h2 id="chain-title" className="sr-only">
        The sentence so far
      </h2>
      <div className="chain-form">
        <p className="sentence">
          {SEED.map((w, i) => (
            <span key={`s${i}`} className="word word-seed">
              {w}
            </span>
          ))}
          {words.map((w, i) => (
            <span key={`w${i}`} className="word word-added" data-tilt={i % 3}>
              {w}
            </span>
          ))}
          {!full && (
            <span className="blank">
              <input
                ref={input}
                id={ids.input}
                className="blank-input"
                style={{ inlineSize: `${Math.min(Math.max(6, [...draft].length + 1), MAX_LENGTH + 1)}ch` }}
                type="text"
                name="word"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (error) setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    add();
                  }
                }}
                maxLength={MAX_LENGTH + 4}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="done"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${ids.error} ${ids.hint}` : ids.hint}
              />
            </span>
          )}
        </p>
        {full ? (
          <div className="chain-row">
            <p className="note">The sentence is full.</p>
            <button type="button" className="btn btn-primary" onClick={startOver}>
              Start a new sentence
            </button>
          </div>
        ) : (
          <div className="chain-row">
            <label htmlFor={ids.input} className="chain-label">
              Your word fills the blank
            </label>
            <div className="chain-actions">
              <button type="button" className="btn btn-primary" onClick={add}>
                Add word
              </button>
              <button type="button" className="btn" onClick={removeLast} disabled={words.length === 0}>
                Remove last word
              </button>
            </div>
          </div>
        )}
        {error && (
          <p id={ids.error} className="note note-error">
            {error}
          </p>
        )}
        <p id={ids.hint} className="note">
          {kept ? "One word, no spaces. Words stay in this browser." : "One word, no spaces. Words clear when you leave this page."}
        </p>
        <p className="note count">{words.length === 1 ? "1 word added here" : `${words.length} words added here`}</p>
        <p className="sr-only" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}

export function useWords(): [string[], (w: string[]) => void] {
  const [words, setWords] = useState<string[]>(() => loadWords(safeStorage()));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    saveWords(safeStorage(), words);
  }, [words]);
  return [words, setWords];
}
