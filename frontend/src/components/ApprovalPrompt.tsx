import { useState } from "react";
import { ApiError, useAnswer, useRequests } from "../api";
import { KIND_ICON } from "../constants";
import { useSettings } from "../settings";
import { fmtLeft, iname, useNow } from "../util";
import { Icon, Pill, PinInput } from "./ui";

const LABEL: Record<string, string> = {
  card: "doc.NATIONAL_ID", IDPOOR: "prog.IDPOOR", HEF: "prog.HEF", NSSF: "prog.NSSF", FAMILY_PACKAGE: "prog.FAMILY_PACKAGE", payment: "payment", shock: "shocks",
  identity: "idrisk", referrals: "referrals", households: "households", priority: "priority", education: "p.education", clinical: "p.clinical",
  vehicle: "p.vehicles", residence: "p.residence", civil: "p.civil", lostid: "p.lostid", business: "p.business", applications: "p.applications", flood: "p.flood",
};

/** Shown over any citizen screen while an institution is waiting: nothing is read until they tap Approve. */
export function ApprovalPrompt() {
  const { t, lang } = useSettings();
  const q = useRequests(true);
  const answer = useAnswer();
  const now = useNow();
  const [pin, setPin] = useState("");
  const [bad, setBad] = useState("");
  const r = q.data?.requests.find(x => new Date(x.expires_at).getTime() > now);
  if (!r) return null;
  return (
    <div className="sheet-wrap">
      <div className="sheet-back" />
      <section className="sheet ask" role="alertdialog" aria-modal="true">
        <div className="sheet-grip" />
        <div className="row">
          <Icon n={KIND_ICON[r.institution.kind] ?? "lock"} className="lg" />
          <div className="grow wraps"><h2>{iname(r.institution, lang)}</h2><div className="small muted">{t("ask.title")}</div></div>
          <Pill icon="clock" tone="amber">{fmtLeft(new Date(r.expires_at).getTime() - now)}</Pill>
        </div>
        <div className="row wrap tight">{r.items.map(i => <Pill key={i} icon="check" tone="grey">{t(LABEL[i] ?? i)}</Pill>)}</div>
        <PinInput label={t("pin.enter")} value={pin} onChange={v => { setPin(v); setBad(""); }} />
        {bad && <div className="alert" role="alert"><Icon n="warn" />{t(`err.${bad}`)}</div>}
        <button className="btn btn-block" disabled={answer.isPending || pin.length !== 6} onClick={() => answer.mutate({ id: r.id, approve: true, pin }, {
          onSuccess: () => setPin(""), onError: e => { setPin(""); setBad((e as ApiError).code); },
        })}><Icon n="check" />{t("ask.approve")}</button>
        <button className="btn btn-ghost btn-block" disabled={answer.isPending} onClick={() => answer.mutate({ id: r.id, approve: false })}><Icon n="x" />{t("ask.deny")}</button>
      </section>
    </div>
  );
}
