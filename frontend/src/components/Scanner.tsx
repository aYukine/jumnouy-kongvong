import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { useT } from "../settings";
import { useSheet } from "../sheet";
import { Icon } from "./ui";

function decode(data: Uint8ClampedArray, w: number, h: number): string | null {
  return jsQR(data, w, h, { inversionAttempts: "attemptBoth" })?.data || null;
}

/** Camera QR reader (jsQR on video frames) with an "upload an image" fallback for desktops / no camera. */
export function Scanner({ onCode, busy = false }: { onCode(code: string): void; busy?: boolean }) {
  const t = useT();
  const { toast } = useSheet();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cb = useRef(onCode); cb.current = onCode;
  const last = useRef({ code: "", at: 0 });
  const busyRef = useRef(busy); busyRef.current = busy;
  const [state, setState] = useState<"starting" | "live" | "nocam">("starting");

  const emit = useCallback((code: string) => {
    const now = Date.now();
    if (busyRef.current || (code === last.current.code && now - last.current.at < 2500)) return;
    last.current = { code, at: now };
    cb.current(code);
  }, []);

  useEffect(() => {
    let stream: MediaStream | undefined, raf = 0, stopped = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("nocam");   // needs https or localhost
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }); }
      catch { return setState("nocam"); }
      if (stopped) return stream.getTracks().forEach(x => x.stop());
      const v = video.current!; v.srcObject = stream; await v.play().catch(() => {}); setState("live");
      const c = canvas.current!, ctx = c.getContext("2d", { willReadFrequently: true })!;
      let lastT = 0;
      const tick = (ts: number) => {
        if (stopped) return;
        raf = requestAnimationFrame(tick);
        if (ts - lastT < 120 || v.readyState < 2 || !v.videoWidth) return;
        lastT = ts;
        const s = Math.min(1, 640 / v.videoWidth);
        c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const code = decode(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (code) emit(code);
      };
      raf = requestAnimationFrame(tick);
    })();
    return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach(x => x.stop()); };
  }, [emit]);

  async function fromFile(f: File | undefined) {
    if (!f) return;
    try {
      const bmp = await createImageBitmap(new Blob([await f.arrayBuffer()], { type: f.type }));   // copy first: the input may be reset
      const c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true })!;
      for (const max of [1600, 900, 500]) {          // a QR can be unreadable at one scale and fine at another
        const s = Math.min(1, max / bmp.width);
        c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        const code = decode(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (code) { last.current = { code: "", at: 0 }; return emit(code); }
      }
      toast(t("scan.noqr"));
    } catch (err) { console.error("scan: could not read the image", err); toast(t("scan.noqr")); }
  }

  return (
    <div className="scanner">
      <div className={`viewfinder ${state}`}>
        <video ref={video} playsInline muted />
        <canvas ref={canvas} hidden />
        <div className="vf-frame"><i /><i /><i /><i /><b className="vf-line" /></div>
        {state === "nocam" && <div className="vf-msg"><Icon n="scan" className="xl" /><span>{t("scan.nocam")}</span></div>}
        {state === "starting" && <div className="vf-msg"><div className="spin" /></div>}
        {busy && <div className="vf-msg busy"><div className="spin" /><span>{t("scan.reading")}</span></div>}
      </div>
      <p className="line center-text">{t("scan.hint")}</p>
      <label className="btn btn-ghost btn-block file-btn"><Icon n="image" />{t("scan.image")}
        <input type="file" accept="image/*" onChange={e => { const el = e.target; fromFile(el.files?.[0]).finally(() => { el.value = ""; }); }} />
      </label>
    </div>
  );
}
