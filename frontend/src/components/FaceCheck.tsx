import { useEffect, useRef, useState } from "react";
import { useT } from "../settings";
import { Icon, Pill } from "./ui";

const STEPS = ["face.s.find", "face.s.live", "face.s.match"] as const;
const STEP_MS = 1500;

/** MOCK face check for the first sign-in: it shows where a CamDigiKey face + liveness check goes. Nothing is
 *  compared, and a camera picture never leaves this device (it is not uploaded or stored).
 *  "Play demo" animates the card's mock face; the camera or an uploaded photo plays the same animation over it. */
export function FaceCheck({ mock, onDone }: { mock: string; onDone(): void }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const done = useRef(onDone); done.current = onDone;
  const [mode, setMode] = useState<"idle" | "camera" | "checking">("idle");
  const [shot, setShot] = useState("");
  const [step, setStep] = useState(0);          // while checking: 0..2 = STEPS, 3 = matched
  const [nocam, setNocam] = useState(false);
  const stop = () => { stream.current?.getTracks().forEach(x => x.stop()); stream.current = null; };
  useEffect(() => stop, []);
  useEffect(() => () => { if (shot.startsWith("blob:")) URL.revokeObjectURL(shot); }, [shot]);
  useEffect(() => {
    if (mode !== "checking") return;
    const id = setTimeout(() => (step < STEPS.length ? setStep(step + 1) : done.current()), step < STEPS.length ? STEP_MS : 900);
    return () => clearTimeout(id);
  }, [mode, step]);

  const check = (picture: string) => { stop(); setShot(picture); setStep(0); setMode("checking"); };
  async function openCamera() {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      setMode("camera");
      const v = video.current!; v.srcObject = stream.current; await v.play().catch(() => {});
    } catch { setNocam(true); }      // no camera, refused, or not https
  }
  function capture() {
    const v = video.current!, c = document.createElement("canvas");
    c.width = v.videoWidth || 320; c.height = v.videoHeight || 400;
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    check(c.toDataURL("image/jpeg", .7));
  }

  const ok = mode === "checking" && step === STEPS.length;
  return (
    <div className="card stack face">
      <div className="row"><Icon n="person" className="lg" /><strong className="grow">{t("face.title")}</strong><Pill icon="warn" tone="amber">{t("face.sim")}</Pill></div>
      <div className={`facebox ${mode} s${step}`}>
        <div className="oval">
          <video ref={video} playsInline muted hidden={mode !== "camera"} />
          {mode !== "camera" && <img src={shot || mock} alt="" />}
          {mode === "checking" && !ok && <i className="scanline" />}
          {mode === "checking" && step >= 1 && !ok && <span className="dots" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <b key={i} />)}</span>}
        </div>
        <span className="corners" aria-hidden="true"><i /><i /><i /><i /></span>
        {ok && <span className="tick"><Icon n="check" className="xl" /></span>}
      </div>
      {mode === "checking" && (
        <ul className="facesteps" role="status">
          {STEPS.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : ""}><Icon n={i < step ? "check" : "clock"} className="sm" />{t(s)}</li>)}
        </ul>
      )}
      {mode === "camera" && <button type="button" className="btn btn-block" onClick={capture}><Icon n="check" />{t("face.capture")}</button>}
      {mode === "idle" && (
        <>
          <button type="button" className="btn btn-block" onClick={() => check("")}><Icon n="scan" />{t("face.demo")}</button>
          {!nocam && <button type="button" className="btn btn-ghost btn-block" onClick={openCamera}><Icon n="person" />{t("face.camera")}</button>}
          {nocam && <p className="small muted center-text">{t("scan.nocam")}</p>}
          <label className="btn btn-ghost btn-block file-btn"><Icon n="image" />{t("face.upload")}
            <input type="file" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) check(URL.createObjectURL(file)); }} />
          </label>
        </>
      )}
      <p className="small muted center-text">{t("face.note")}</p>
    </div>
  );
}
