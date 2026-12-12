import type { Lang } from "./i18n";
import type { Area, Institution, Person } from "./api";

export const pname = (p: Person, lang: Lang) => (lang === "km" ? p.name_kh || p.name : p.name) || p.id;
export const iname = (i: Pick<Institution, "name_en" | "name_kh">, lang: Lang) => (lang === "km" ? i.name_kh : i.name_en);
export const areaName = (a: Area | undefined, lang: Lang) => (a ? (lang === "km" ? a.kh || a.en : a.en || a.kh) ?? "" : "");
export const fmtTime = (ts: string, lang: Lang) =>
  new Date(ts).toLocaleString(lang === "km" ? "km-KH" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
export const fmtClock = (ts: string, lang: Lang) =>
  new Date(ts).toLocaleTimeString(lang === "km" ? "km-KH" : "en-GB", { hour: "2-digit", minute: "2-digit" });

import { useEffect, useState } from "react";
/** Re-render every `ms` (for countdowns). */
export function useNow(ms = 1000) {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setN(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return n;
}
export const fmtLeft = (msLeft: number) => {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
export const itemLabel = (t: (k: string) => string, item: string) => (item.startsWith("prog.") ? t(item) : ["shock", "identity", "payment"].includes(item) ? t(`f.${item}`) : t(`prog.${item}`));
