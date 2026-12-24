import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline after the first visit (subway-proof). Production only, so dev never serves stale files.
// The ~7 MB of answer lists are saved in the background a little later, so they don't slow down the first match.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  navigator.serviceWorker.ready.then((r) => setTimeout(() => r.active?.postMessage("lists"), 10_000));
}
