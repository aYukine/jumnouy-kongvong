import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, useCheckCard, useCitizenLogin, type CardOut } from "../api";
import { lazy, Suspense } from "react";
import { Spinner } from "../components/ui";
const Scanner = lazy(() => import("../components/Scanner").then(m => ({ default: m.Scanner })));
import { FaceCheck } from "../components/FaceCheck";
import { Bang, Head, Icon, Pill, PinInput } from "../components/ui";
import { useSettings } from "../settings";

const CHECKS = ["name_en", "name_kh", "dob", "gender", "issued"] as const;

/** Scan the ID card (read from its QR, matched with government records), then the PIN. The first time: a face check
 *  (simulated) and then choosing the PIN. */
export default function LoginCitizen() {
  const { t, lang } = useSettings();
  const nav = useNavigate();
  const check = useCheckCard();
  const login = useCitizenLogin();
  const [card, setCard] = useState("");
  const [info, setInfo] = useState<CardOut | null>(null);
  const [scanning, setScanning] = useState(false);
  const [err, setErr] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [faced, setFaced] = useState(false);
  const msg = (e: unknown) => t(`err.${e instanceof ApiError ? e.code : "x"}`).startsWith("err.") ? t("error") : t(`err.${(e as ApiError).code}`);

  const onCode = (code: string) =>
    check.mutate(code, {
      onSuccess: d => { setCard(code); setInfo(d); setScanning(false); setErr(""); setPin(""); setPin2(""); setFaced(false); },
      onError: e => setErr(msg(e)),
    });

  return (
    <>
      <Head title={t("role.citizen")} line={t("login.citizen.line")} extra={<Bang hint="id.why" title={t("id.scan")} />} />
      <div className="stack">
        {!info && !scanning && (
          <button className="btn btn-block scan-cta" onClick={() => { setScanning(true); setErr(""); }}><Icon n="scan" className="lg" />{t("id.scan")}</button>
        )}
        {!info && scanning && <Suspense fallback={<Spinner />}><Scanner onCode={onCode} busy={check.isPending} /></Suspense>}
        {err && <div className="alert" role="alert"><Icon n="warn" />{err}</div>}

        {info && (
          <form className="stack" onSubmit={e => {
            e.preventDefault(); setErr("");
            if (pin.length !== 6) return;
            if (!info.has_pin && pin !== pin2) return setErr(t("pin.mismatch"));
            login.mutate({ card, pin, face: info.has_pin ? undefined : "simulated" }, { onSuccess: () => nav("/", { replace: true }), onError: x => setErr(msg(x)) });
          }}>
            <div className="card stack">
              <div className="row"><Icon n="card" className="lg" /><strong className="grow ell">{t("id.verified")}</strong><Icon n="check" className="ok" /></div>
              <div className="row wrap">{CHECKS.filter(c => info.verified.includes(c)).map(c => <Pill key={c} icon="check" tone="teal">{t(`chk.${c}`)}</Pill>)}</div>
            </div>
            <label className="input"><span>{t("f.name")}</span><input readOnly value={lang === "km" ? info.name_kh : info.name} /></label>
            <label className="input"><span>{t("f.nid")}</span><input readOnly value={info.number} /></label>
            {!info.has_pin && !faced && <FaceCheck mock={info.photo} onDone={() => setFaced(true)} />}
            {!info.has_pin && faced && <div className="row"><Pill icon="check" tone="teal">{t("face.matched")}</Pill></div>}
            {(info.has_pin || faced) && (
              <>
                <PinInput label={info.has_pin ? t("pin.enter") : t("pin.new")} value={pin} onChange={setPin} />
                {!info.has_pin && <PinInput label={t("pin.again")} value={pin2} onChange={setPin2} />}
                <button className="btn btn-block" disabled={login.isPending || pin.length !== 6 || (!info.has_pin && pin2.length !== 6)}><Icon n="check" />{t("signin")}</button>
              </>
            )}
            <button type="button" className="btn btn-ghost btn-block" onClick={() => { setInfo(null); setCard(""); setScanning(true); setErr(""); }}>{t("id.rescan")}</button>
          </form>
        )}
      </div>
    </>
  );
}
