import { Chain, useWords } from "./Chain";
import { Smiley } from "./Smiley";

export function App() {
  const [words, setWords] = useWords();
  return (
    <div className="page">
      <header className="top">
        <span className="logo">changeme</span>
      </header>
      <main className="stage">
        <div className="intro">
          <h1>Fill the blank.</h1>
          <p className="lede">Add one word, then leave room for the next person.</p>
        </div>
        <Smiley />
        <Chain words={words} onChange={setWords} />
      </main>
    </div>
  );
}
