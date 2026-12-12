import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, useInstitutionLogin } from "../api";
import { Bang, Head, Icon } from "../components/ui";
import { useSettings } from "../settings";

/** Institution sign-in: its code and passcode. There is no public list of institutions to browse. */
export default function LoginInstitution() {
  const { t } = useSettings();
  const nav = useNavigate();
  const login = useInstitutionLogin();
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const fail = (e: unknown) => { const k = `err.${(e as ApiError).code}`; setErr(t(k) === k ? t("error") : t(k)); };

  return (
    <>
      <Head title={t("role.institution")} line={t("login.inst.line")} extra={<Bang hint="inst.why" />} />
      <form className="stack" onSubmit={e => {
        e.preventDefault(); setErr("");
        login.mutate({ institution_id: code.trim().toUpperCase(), passcode: pass }, { onSuccess: () => nav("/", { replace: true }), onError: fail });
      }}>
        {err && <div className="alert" role="alert"><Icon n="warn" />{err}</div>}
        <label className="input"><span>{t("inst.code")}</span>
          <input autoCapitalize="characters" autoComplete="username" spellCheck={false} required placeholder="HC-01" value={code} onChange={e => setCode(e.target.value)} autoFocus />
        </label>
        <label className="input"><span>{t("inst.pass")}</span>
          <input type="password" autoComplete="current-password" required value={pass} onChange={e => setPass(e.target.value)} />
        </label>
        <button className="btn btn-block" disabled={!code.trim() || !pass || login.isPending}><Icon n="key" />{t("signin")}</button>
      </form>
    </>
  );
}
