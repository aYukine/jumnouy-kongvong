import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { dict, type Key, type Lang } from "./i18n";

export type Theme = "light" | "dark";
export type Palette = "blue" | "violet" | "rose";
export const PALETTES: Record<Palette, string> = { blue: "#7fb2ec", violet: "#b4a3ee", rose: "#f0a4bf" };

const Q = new URLSearchParams(location.search); // ?lang=&theme=&palette=&app=1 — handy for testing
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const pick = <T extends string>(k: string, ok: readonly T[], d: T): T => {
  const v = Q.get(k) ?? store.get(k);
  return ok.includes(v as T) ? (v as T) : d;
};

// ---- PWA install prompt (captured at load: the event fires once, before React mounts) ----
type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<unknown> };
let deferredInstall: InstallEvent | null = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e as InstallEvent; });

if (Q.get("app") === "1") sessionStorage.setItem("app", "1");
const detectApp = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true ||
  sessionStorage.getItem("app") === "1";

function useMedia(query: string) {
  const [m, setM] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query), on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return m;
}

interface Ctx {
  lang: Lang; toggleLang(): void;
  theme: Theme; toggleTheme(): void;
  palette: Palette; setPalette(p: Palette): void;
  t(key: string, vars?: Record<string, string | number>): string;
  appMode: boolean;
  /** phone-shaped (narrow) or installed app: navigation + toolbar live at the bottom */
  bottom: boolean;
  install(): Promise<"prompted" | "manual">;
}
const SettingsCtx = createContext<Ctx>(null!);
export const useSettings = () => useContext(SettingsCtx);
export const useT = () => useContext(SettingsCtx).t;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => pick("lang", ["km", "en"], "km"));
  const [theme, setTheme] = useState<Theme>(() => pick("theme", ["light", "dark"], matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  const [palette, setPaletteState] = useState<Palette>(() => pick("palette", ["blue", "violet", "rose"], "blue"));
  const narrow = useMedia("(max-width: 719px)");
  const standalone = useMedia("(display-mode: standalone)");
  const appMode = standalone || detectApp();

  useEffect(() => {
    const d = document.documentElement;
    d.lang = lang; d.dataset.theme = theme; d.dataset.palette = palette;
    store.set("lang", lang); store.set("theme", theme); store.set("palette", palette);
    const id = requestAnimationFrame(() =>
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(d).getPropertyValue("--bg").trim() || "#fff"));
    return () => cancelAnimationFrame(id);
  }, [lang, theme, palette]);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => {
    let s = dict[lang][key as Key] ?? dict.en[key as Key] ?? key;
    if (vars) for (const k in vars) s = s.replace(`{${k}}`, String(vars[k]));
    return s;
  }, [lang]);

  const value = useMemo<Ctx>(() => ({
    lang, toggleLang: () => setLang(l => (l === "km" ? "en" : "km")),
    theme, toggleTheme: () => setTheme(x => (x === "dark" ? "light" : "dark")),
    palette, setPalette: setPaletteState,
    t, appMode, bottom: narrow || appMode,
    install: async () => {
      if (!deferredInstall) return "manual";
      await deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null;
      return "prompted";
    },
  }), [lang, theme, palette, t, appMode, narrow]);

  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}
