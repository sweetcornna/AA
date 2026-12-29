import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Route, Routes } from "react-router-dom";
import { queryClient } from "./lib/queryClient";
import { isNativeShell } from "./lib/web";
import "./index.css";

const CloudApp = lazy(() => import("./App").then((m) => ({ default: m.App })));
const LocalLedger = lazy(() => import("./features/local/LocalLedger"));

// Lets the stylesheet frame the app column in a desktop browser without
// touching how it renders inside the native shells.
document.documentElement.dataset.platform = isNativeShell() ? "native" : "web";

const buildSupabaseOrigin = import.meta.env.VITE_SUPABASE_ORIGIN;
if (buildSupabaseOrigin && buildSupabaseOrigin.length < 1) {
  throw new Error("invalid build origin marker");
}

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing #root element");

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* HashRouter is robust inside Tauri's file:// webview on all platforms. */}
      <HashRouter>
        <Suspense
          fallback={
            <p className="p-6" role="status">
              正在打开账本…
            </p>
          }
        >
          <Routes>
            <Route path="/local" element={<LocalLedger />} />
            <Route path="*" element={<CloudApp />} />
          </Routes>
        </Suspense>
      </HashRouter>
    </QueryClientProvider>
  </StrictMode>,
);
