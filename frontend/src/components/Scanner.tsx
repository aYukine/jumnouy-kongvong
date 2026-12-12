import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { useT } from "../settings";
import { useSheet } from "../sheet";
import { Icon } from "./ui";

/** iPhone / iPad (every browser there is Safari underneath; newer iPads call themselves "Macintosh"). */
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);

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
  const [state, setState] = useState<"idle" | "starting" | "live" | "nocam">(IOS ? "idle" : "starting");
  const [why, setWhy] = useState("");           // why there is no picture, in words the person can act on
  const [slow, setSlow] = useState(false);
  const cam = useRef<{ stream?: MediaStream; raf: number; gone: boolean }>({ raf: 0, gone: false });

  const stop = useCallback(() => {
    cancelAnimationFrame(cam.current.raf);
    cam.current.stream?.getTracks().forEach(x => x.stop());
    cam.current.stream = undefined;
  }, []);

  const emit = useCallback((code: string) => {
    const now = Date.now();
    if (busyRef.current || (code === last.current.code && now - last.current.at < 2500)) return;
    last.current = { code, at: now };
    cb.current(code);
  }, []);

  /** getUserMedia is the first thing done here, so a tap on "Open camera" counts as the user asking (iOS needs that). */
  const start = useCallback(() => {
    const fail = (reason: string) => { setWhy(reason); setState("nocam"); };
    if (!window.isSecureContext) return fail("cam.https");                     // plain http: the browser hides the camera
    if (!navigator.mediaDevices?.getUserMedia) return fail("cam.browser");     // e.g. a browser inside a chat app
    stop();
    const asked = navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    setState("starting"); setWhy(""); setSlow(false);
    asked.then(async stream => {
      if (cam.current.gone) return stream.getTracks().forEach(x => x.stop());
      cam.current.stream = stream;
      const v = video.current!; v.srcObject = stream; await v.play().catch(() => {}); setState("live");
      const c = canvas.current!, ctx = c.getContext("2d", { willReadFrequently: true })!;
      let lastT = 0;
      const tick = (ts: number) => {
        if (cam.current.gone) return;
        cam.current.raf = requestAnimationFrame(tick);
        if (ts - lastT < 120 || v.readyState < 2 || !v.videoWidth) return;
        lastT = ts;
        const s = Math.min(1, 640 / v.videoWidth);
        c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const code = decode(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (code) emit(code);
      };
      cam.current.raf = requestAnimationFrame(tick);
    }, (e: DOMException) => fail(e.name === "NotAllowedError" ? "cam.blocked" : "scan.nocam"));
  }, [emit, stop]);

  useEffect(() => {
    cam.current.gone = false;
    if (!IOS) start();
    return () => { cam.current.gone = true; stop(); };
  }, [start, stop]);

  useEffect(() => {                              // no answer after a few seconds: offer the button
    if (state !== "starting") return;
    const id = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(id);
  }, [state]);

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
        <video ref={video} playsInline muted autoPlay />
        <canvas ref={canvas} hidden />
        <div className="vf-frame"><i /><i /><i /><i /><b className="vf-line" /></div>
        {(state === "idle" || state === "nocam" || (state === "starting" && slow)) && (
          <div className="vf-msg">
            <Icon n="scan" className="xl" />
            {state === "nocam" && <span>{t(why || "scan.nocam")}</span>}
            {why !== "cam.https" && why !== "cam.browser" && <button type="button" className="btn" onClick={start}>{t("cam.open")}</button>}
          </div>
        )}
        {state === "starting" && !slow && <div className="vf-msg"><div className="spin" /></div>}
        {busy && <div className="vf-msg busy"><div className="spin" /><span>{t("scan.reading")}</span></div>}
      </div>
      <p className="line center-text">{t("scan.hint")}</p>
      <label className="btn btn-ghost btn-block file-btn"><Icon n="image" />{t("scan.image")}
        <input type="file" accept="image/*" onChange={e => { const el = e.target; fromFile(el.files?.[0]).finally(() => { el.value = ""; }); }} />
      </label>
    </div>
  );
}
