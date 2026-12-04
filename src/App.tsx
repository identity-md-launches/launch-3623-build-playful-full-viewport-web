import { Scene } from "./Scene";

// Full-viewport frame: the island fills the whole page. No visible title, hint or buttons; the
// name stays as a screen-reader heading so the page still has one.
export function App() {
  return (
    <main className="page">
      <h1 className="sr-only">changeme</h1>
      <Scene />
    </main>
  );
}
