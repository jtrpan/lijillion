import { useEffect, useMemo, useRef } from "react";
import { frontPage } from "../lib/paper.ts";
import type { Run } from "./GameScreen.tsx";
import { Overlay } from "./ui.tsx";

/** The end of a match as a newspaper front page, over the recap. Still and silent; one tap (or any key) puts it away. */
export function FrontPage({ run, onClose }: { run: Run; onClose: () => void }) {
  const p = useMemo(() => frontPage(run.label, run.prompts, run.outcomes), [run]);
  const close = useRef<HTMLButtonElement>(null), done = useRef(onClose);
  done.current = onClose;
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => ["Escape", "Enter", " "].includes(e.key) && (e.preventDefault(), done.current());
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <Overlay>
      <div role="dialog" aria-modal="true" aria-label="The match on the front page" className="paper-wrap" onClick={onClose}>
        <article className="paper">
          <p className="paper-top"><span>{p.edition}</span><span>Price: 5 souls</span></p>
          <h2 className="paper-mast">The Lijiang Times</h2>
          <h3 className="paper-head">{p.headline}</h3>
          <p className="paper-deck">{p.deck}</p>
          <div className="paper-cols">
            {p.stories.map((s) => (
              <section key={s.title}>
                <h4>{s.title}</h4>
                <p>{s.body}</p>
              </section>
            ))}
          </div>
          <button ref={close} className="paper-tap" onClick={onClose}>Tap anywhere to read on</button>
        </article>
      </div>
    </Overlay>
  );
}
