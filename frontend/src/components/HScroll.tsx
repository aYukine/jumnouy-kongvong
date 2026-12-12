import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./ui";

/** A row that scrolls inside its own box, with arrow buttons (never scrolls the page sideways). */
export function HScroll({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: true, r: false });
  useEffect(() => {
    const el = box.current!;
    const up = () => setEdge({ l: el.scrollLeft <= 2, r: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    up(); el.addEventListener("scroll", up, { passive: true });
    const ro = new ResizeObserver(up); ro.observe(el);
    return () => { el.removeEventListener("scroll", up); ro.disconnect(); };
  }, [children]);
  const go = (d: number) => box.current?.scrollBy({ left: 160 * d, behavior: "smooth" });
  return (
    <div className="hscroll">
      <button className="arrow" disabled={edge.l} onClick={() => go(-1)} aria-label="←"><Icon n="left" className="sm" /></button>
      <div className="hscroll-box" ref={box}>{children}</div>
      <button className="arrow" disabled={edge.r} onClick={() => go(1)} aria-label="→"><Icon n="right" className="sm" /></button>
    </div>
  );
}
