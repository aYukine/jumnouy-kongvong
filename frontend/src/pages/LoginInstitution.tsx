import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, useInstitutionLogin, useInstitutions } from "../api";
import { Bang, ErrorView, Head, Icon, Pill, Spinner } from "../components/ui";
import { KIND_ICON } from "../constants";
import { useSettings } from "../settings";
import { iname } from "../util";

/** Pick one of the seeded institutes, enter its passcode. */
export default function LoginInstitution() {
  const { t, lang } = useSettings();
  const nav = useNavigate();
  const list = useInstitutions();
  const login = useInstitutionLogin();
  const [id, setId] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");

  return (
    <div className="fill">
      <Head title={t("role.institution")} line={t("login.inst.line")} extra={<Bang hint="inst.why" />} />
      <div className="stack">
        <div className="pick">
          <div className="pick-list">
            {list.isLoading ? <Spinner /> : list.isError ? <ErrorView onRetry={() => list.refetch()} /> : list.data!.map(i => (
              <button key={i.id} className="pick-row" aria-pressed={id === i.id} onClick={() => { setId(i.id); setErr(""); }}>
                <span className="avatar"><Icon n={KIND_ICON[i.kind] ?? "clinic"} /></span>
                <span className="grow"><span className="ell strong block">{iname(i, lang)}</span>
                  <span className="small muted ell block">{lang === "km" ? i.area_kh : i.area_en} · {i.id}</span></span>
                <Pill icon={KIND_ICON[i.kind] ?? "clinic"} tone="grey">{t(`kind.${i.kind}`)}</Pill>
              </button>
            ))}
          </div>
        </div>
        <form className="stack nogrow" onSubmit={e => {
          e.preventDefault(); setErr("");
          login.mutate({ institution_id: id, passcode: pass }, { onSuccess: () => nav("/", { replace: true }), onError: x => setErr(t(`err.${(x as ApiError).code}`).startsWith("err.") ? t("error") : t(`err.${(x as ApiError).code}`)) });
        }}>
          {err && <div className="alert" role="alert"><Icon n="warn" />{err}</div>}
          <label className="input"><span>{t("inst.pass")}</span><input type="password" autoComplete="current-password" required value={pass} onChange={e => setPass(e.target.value)} /></label>
          <button className="btn btn-block" disabled={!id || !pass || login.isPending}><Icon n="key" />{t("signin")}</button>
        </form>
      </div>
    </div>
  );
}
