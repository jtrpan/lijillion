import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { askAgain } from "./lib/lists-browser.ts";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline after the first visit (subway-proof). Production only, so dev never serves stale files.
// The answer lists (8 MB) are saved in the background a little later, so they don't slow down the first match. All but the songs and albums, another 8 MB:
// a phone gets one of those when its prompt comes up. What this tab loaded before the worker was there is asked for again (the browser still has it), so the worker keeps it.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  navigator.serviceWorker.ready.then((r) => setTimeout(() => {
    r.active?.postMessage("lists");
    askAgain();
  }, 10_000));
}
