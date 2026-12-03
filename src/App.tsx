import { Scene } from "./Scene";

// Full-viewport frame: the name at the top left, the island filling the middle, its controls below.
// No headline: the island and its smiley sun are the page.
export function App() {
  return (
    <div className="page">
      <header className="top">
        <h1 className="logo">changeme</h1>
      </header>
      <main className="stage">
        <Scene />
      </main>
    </div>
  );
}
