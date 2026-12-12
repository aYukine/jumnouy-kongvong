import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { ScanOut } from "./api";

/** The last scan result, held in MEMORY only (never stored). Cleared on "done", on expiry and on sign-out. */
interface Ctx { result: ScanOut | null; setResult(r: ScanOut | null): void }
const ScanCtx = createContext<Ctx>(null!);
export const useScanResult = () => useContext(ScanCtx);

export function ScanProvider({ children }: { children: ReactNode }) {
  const [result, setResult] = useState<ScanOut | null>(null);
  useEffect(() => {
    if (!result) return;
    const ms = new Date(result.share.expires_at).getTime() - Date.now();
    const id = setTimeout(() => setResult(null), Math.max(ms, 0));   // the QR's lifeline ended: drop the data
    return () => clearTimeout(id);
  }, [result]);
  return <ScanCtx.Provider value={{ result, setResult }}>{children}</ScanCtx.Provider>;
}
