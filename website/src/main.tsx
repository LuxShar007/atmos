import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { App } from "./App";
import "./index.css";

const rootEl = document.getElementById("root")!;
const analyticsEnabled = import.meta.env.VITE_ENABLE_VERCEL_ANALYTICS === "true";
const appTree = (
  <StrictMode>
    <App />
    {analyticsEnabled && <Analytics />}
  </StrictMode>
);

if (rootEl.hasChildNodes()) {
  hydrateRoot(rootEl, appTree);
} else {
  createRoot(rootEl).render(appTree);
}
