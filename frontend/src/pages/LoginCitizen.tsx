import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, useCheckCard, useCitizenLogin, type CardOut } from "../api";
import { lazy, Suspense } from "react";
import { Spinner } from "../components/ui";
const Scanner = lazy(() => import("../components/Scanner").then(m => ({ default: m.Scanner })));
import { Bang, Head, Icon, Pill } from "../components/ui";
import { useSettings } from "../settings";

const CHECKS = ["name_en", "name_kh", "dob", "gender", "issued"] as const;

/** Sign in = scan the ID card (data is read from the card's QR) -> matched with government records -> done. */
export default function LoginCitizen() {
  const { t, lang } = useSettings();
  const nav = useNavigate();
  const check = useCheckCard();
  const login = useCitizenLogin();
  const [card, setCard] = useState("");
  const [info, setInfo] = useState<CardOut | null>(null);
  const [scanning, setScanning] = useState(false);
  const [err, setErr] = useState("");
  const msg = (e: unknown) => t(`err.${e instanceof ApiError ? e.code : "x"}`).startsWith("err.") ? t("error") : t(`err.${(e as ApiError).code}`);

  const onCode = (code: string) =>
    check.mutate(code, {
      onSuccess: d => { setCard(code); setInfo(d); setScanning(false); setErr(""); },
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
            login.mutate({ card }, { onSuccess: () => nav("/", { replace: true }), onError: x => setErr(msg(x)) });
          }}>
            <div className="card stack">
              <div className="row"><Icon n="card" className="lg" /><strong className="grow ell">{t("id.verified")}</strong><Icon n="check" className="ok" /></div>
              <div className="row wrap">{CHECKS.filter(c => info.verified.includes(c)).map(c => <Pill key={c} icon="check" tone="teal">{t(`chk.${c}`)}</Pill>)}</div>
            </div>
            <label className="input"><span>{t("f.name")}</span><input readOnly value={lang === "km" ? info.name_kh : info.name} /></label>
            <label className="input"><span>{t("f.nid")}</span><input readOnly value={info.number} /></label>
            <button className="btn btn-block" disabled={login.isPending}><Icon n="check" />{t("signin")}</button>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => { setInfo(null); setCard(""); setScanning(true); setErr(""); }}>{t("id.rescan")}</button>
          </form>
        )}
      </div>
    </>
  );
}
