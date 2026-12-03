import { Fragment, useEffect, useRef, useState } from "react";
import { FACE_OPEN, FACE_WINK } from "./face";

// The centred ASCII face. It winks while a mouse pointer is over it, after a tap, or while any of its
// characters are selected, so pointer, touch and keyboard (via "Select the face") all reach the wink.
export function Smiley() {
  const pre = useRef<HTMLPreElement>(null);
  const [hovered, setHovered] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [selected, setSelected] = useState(false);
  const winking = hovered || tapped || selected;

  useEffect(() => {
    const onSelection = () => {
      const sel = document.getSelection();
      const node = pre.current;
      setSelected(!!sel && !!node && !sel.isCollapsed && sel.rangeCount > 0 && sel.getRangeAt(0).intersectsNode(node));
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, []);

  useEffect(() => {
    if (!tapped) return;
    const id = window.setTimeout(() => setTapped(false), 1400);
    return () => window.clearTimeout(id);
  }, [tapped]);

  const selectFace = () => {
    const node = pre.current;
    const sel = document.getSelection();
    if (!node || !sel) return;
    sel.selectAllChildren(node);
  };

  return (
    <figure className="face" data-winking={winking}>
      <div className="face-tilt">
        <div className="face-card">
          <pre
            ref={pre}
            className="face-art"
            aria-label={winking ? "ASCII smiley, winking" : "ASCII smiley"}
            role="img"
            onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
            onPointerUp={(e) => e.pointerType !== "mouse" && setTapped(true)}
          >
            {/* One span per row: swapping a row's text keeps a selection anchored on the pre intact. */}
            {(winking ? FACE_WINK : FACE_OPEN).map((row, i, rows) => (
              <Fragment key={i}>
                <span>{row}</span>
                {i < rows.length - 1 ? "\n" : null}
              </Fragment>
            ))}
          </pre>
        </div>
      </div>
      <figcaption className="face-caption">
        <span>Hover or tap to wink.</span>
        <button type="button" className="btn" onClick={selectFace}>
          Select the face
        </button>
      </figcaption>
    </figure>
  );
}
