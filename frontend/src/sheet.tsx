import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "./settings";

interface Ctx { open(node: ReactNode): void; close(): void; toast(msg: string): void }
const SheetCtx = createContext<Ctx>(null!);
export const useSheet = () => useContext(SheetCtx);

export function SheetProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [node, setNode] = useState<ReactNode>(null);
  const [msg, setMsg] = useState("");
  const timer = useRef<number>(0);
  const close = useCallback(() => setNode(null), []);
  const toast = useCallback((m: string) => {
    setMsg(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(""), 2400);
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [close]);

  return (
    <SheetCtx.Provider value={{ open: setNode, close, toast }}>
      {children}
      {node && (
        <div className="sheet-wrap">
          <div className="sheet-back" onClick={close} />
          <section className="sheet" role="dialog" aria-modal="true">
            <div className="sheet-grip" />
            {node}
            <button className="btn btn-ghost sheet-close" onClick={close}>{t("close")}</button>
          </section>
        </div>
      )}
      {msg && <div className="toast" role="status">{msg}</div>}
    </SheetCtx.Provider>
  );
}
