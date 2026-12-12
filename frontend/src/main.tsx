import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { PersonProvider } from "./person";
import { SettingsProvider } from "./settings";
import { SheetProvider } from "./sheet";
import "./styles.css";

// Every profile read lands in the citizen's audit trail, so never refetch just because the tab regained focus.
const qc = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 30_000 } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SettingsProvider>
      <SheetProvider>
        <PersonProvider>
          <QueryClientProvider client={qc}>
            <BrowserRouter><App /></BrowserRouter>
          </QueryClientProvider>
        </PersonProvider>
      </SheetProvider>
    </SettingsProvider>
  </StrictMode>,
);

// Offline shell: production only (in dev it would cache stale modules).
if ("serviceWorker" in navigator) {
  if (import.meta.env.PROD) navigator.serviceWorker.register("/sw.js").catch(() => {});
  else navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
}
