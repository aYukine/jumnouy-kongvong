import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { ScanProvider } from "./scan";
import { SettingsProvider } from "./settings";
import { SheetProvider } from "./sheet";
import "./styles.css";

// Institution reads land in the citizen's audit trail, and the QR must not be re-issued needlessly: no refetch on focus.
const qc = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 30_000 } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SettingsProvider>
      <SheetProvider>
        <ScanProvider>
          <QueryClientProvider client={qc}>
            <BrowserRouter><App /></BrowserRouter>
          </QueryClientProvider>
        </ScanProvider>
      </SheetProvider>
    </SettingsProvider>
  </StrictMode>,
);

// Offline shell: production only (in dev it would cache stale modules).
if ("serviceWorker" in navigator) {
  if (import.meta.env.PROD) navigator.serviceWorker.register("/sw.js").catch(() => {});
  else navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
}
