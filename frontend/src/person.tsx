import { createContext, useContext, useState, type ReactNode } from "react";
import type { Lang } from "./i18n";
import type { Person } from "./api";

interface Ctx { pid: string; setPid(id: string): void; cpid: string; setCpid(id: string): void }
const PersonCtx = createContext<Ctx>(null!);
export const usePerson = () => useContext(PersonCtx);

const KEY = "pid";
const Q = new URLSearchParams(location.search).get("pid");
const read = () => { try { return Q || localStorage.getItem(KEY) || ""; } catch { return Q || ""; } };

/** `pid` = the signed-in family/log person (remembered). `cpid` = the clinic's current patient (not remembered). */
export function PersonProvider({ children }: { children: ReactNode }) {
  const [pid, set] = useState(read);
  const [cpid, setCpid] = useState("");
  const setPid = (id: string) => { set(id); try { localStorage.setItem(KEY, id); } catch { /* ignore */ } };
  return <PersonCtx.Provider value={{ pid, setPid, cpid, setCpid }}>{children}</PersonCtx.Provider>;
}

export const pname = (p: Person, lang: Lang) => (lang === "km" ? p.name_kh || p.name : p.name) || p.id;
export const fmtTime = (ts: string, lang: Lang) =>
  new Date(ts).toLocaleString(lang === "km" ? "km-KH" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
