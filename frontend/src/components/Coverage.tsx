import type { ReactNode } from "react";
import type { Coverage, Identity, Profile, ProgStatus, Programme } from "../api";
import { PROGRAMMES } from "../api";
import { EV_ICON, ST, type Tone } from "../constants";
import { useT } from "../settings";
import { Bang, Icon, Meta, Pill } from "./ui";

/** A titled group. Every kind of information lives in one of these, so the page reads as a few clear blocks. */
export function Panel({ icon, title, right, why, children }: { icon: string; title: string; right?: ReactNode; why?: string; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-h"><Icon n={icon} /><span className="grow ell">{title}</span>{right}{why && <Bang hint={why} />}</div>
      {children}
    </section>
  );
}

/** One line inside a panel: [icon] name / small detail ........ status. */
export function Row({ icon, tone = "grey", title, sub, extra, right }: { icon: string; tone?: Tone; title: ReactNode; sub?: ReactNode; extra?: ReactNode; right?: ReactNode }) {
  return (
    <div className="lrow">
      <span className={`lic ${tone}`}><Icon n={icon} /></span>
      <div className="grow wraps"><div className="strong">{title}</div>{sub && <div className="small muted ell">{sub}</div>}{extra && <div className="row wrap tight">{extra}</div>}</div>
      {right}
    </div>
  );
}

const present = (cov: Coverage) => PROGRAMMES.filter(c => cov[c]);
export const activeCount = (cov: Coverage) => present(cov).filter(c => cov[c]!.status === "ELIGIBLE").length;

const POOR: Programme[] = ["IDPOOR", "HEF", "FAMILY_PACKAGE"];
type Pay = { status: string; amount?: string; currency?: string };

function ProgRow({ code, d }: { code: Programme; d: ProgStatus }) {
  const t = useT();
  const [icon, tone] = ST[d.status] ?? ST.UNKNOWN;
  return (
    <Row icon={icon} tone={tone} title={t(`prog.${code}`)}
      sub={d.status === "NONE" ? t("st.NONE") : <><Icon n={d.scope === "household" ? "family" : "person"} className="sm" /> {d.valid_until ?? ""}</>}
      extra={<Meta items={[d.basis && t(`bas.${d.basis}`), d.assessed_on && t("cov.assessed", { d: d.assessed_on })]} />}
      right={<><span className="tag">{d.owner}</span><Pill icon={icon} tone={tone}>{t(`st.${d.status}`)}</Pill></>} />
  );
}

function PayRow({ p }: { p: Pay }) {
  const t = useT();
  const paid = p.status === "PAID";
  const cur = p.currency ? (t(`cur.${p.currency}`) === `cur.${p.currency}` ? p.currency : t(`cur.${p.currency}`)) : "";
  return (
    <Row icon="pay" tone={paid ? "teal" : "amber"} title={t("payment")} sub={p.amount ? `${Number(p.amount).toLocaleString()} ${cur}`.trim() : t("none")}
      right={<Pill icon={paid ? "check" : "clock"} tone={paid ? "teal" : "amber"}>{t(`pay.${p.status}`)}</Pill>} />
  );
}

/** Two groups: assessed support for poor households, and ONE NSSF box (the membership row, then payment rows,
 *  because NSSF is something you pay into). `payments === undefined` means "not shared"; `[]` means "none". */
export function ProgPanel({ cov, payments }: { cov: Coverage; payments?: Pay[] }) {
  const t = useT();
  const poor = POOR.filter(c => cov[c]);
  const nssf = cov.NSSF;
  const active = poor.filter(c => cov[c]!.status === "ELIGIBLE").length;
  return (
    <>
      {poor.length > 0 && (
        <Panel icon="family" title={t("grp.poor")} right={<Pill icon="check" tone={active ? "teal" : "grey"}>{`${active}/${poor.length}`}</Pill>} why="grp.poor.why">
          <div className="lrows">{poor.map(c => <ProgRow key={c} code={c} d={cov[c]!} />)}</div>
        </Panel>
      )}
      {(nssf || payments !== undefined) && (
        <Panel icon="job" title={t("prog.NSSF")} why="grp.ins.why">
          <div className="lrows">
            {nssf && <ProgRow code="NSSF" d={nssf} />}
            {payments?.map((p, i) => <PayRow key={i} p={p} />)}
            {payments?.length === 0 && <Row icon="pay" title={t("payment")} sub={t("none")} />}
          </div>
        </Panel>
      )}
    </>
  );
}

export function ShocksPanel({ shocks, referrals }: { shocks?: { id: string; type: string; date: string; source_ref?: string }[]; referrals?: { id?: string; status: string; priority: string; shock_event_id?: string }[] }) {
  const t = useT();
  if (!shocks) return null;
  return (
    <Panel icon="flood" title={t("shocks")} right={<Pill icon="warn" tone={shocks.length ? "amber" : "grey"}>{shocks.length}</Pill>}>
      <div className="lrows">
        {shocks.length ? shocks.map(s => <Row key={s.id} icon={EV_ICON[s.type] ?? "other"} tone="amber" title={t(`ev.${s.type}`)} sub={s.date} />) : <Row icon="check" title={t("none")} />}
        {referrals?.map((r, i) => <Row key={i} icon="cases" title={t("referrals")} sub={t(`lv.${r.priority === "HIGH" ? "high" : r.priority === "LOW" ? "low" : "mid"}`)} right={<Pill icon="check" tone="grey">{t(`ref.${r.status}`)}</Pill>} />)}
      </div>
    </Panel>
  );
}

export function IdentityPanel({ id }: { id?: Identity }) {
  const t = useT();
  if (!id) return null;
  const bad = id.docs.filter(d => d.status !== "VALID").length;
  return (
    <Panel icon="card" title={t("idrisk")} right={bad ? <Pill icon="warn" tone="amber">{bad}</Pill> : <Pill icon="check" tone="teal">{t("idstat.VERIFIED")}</Pill>}>
      <div className="lrows">
        {id.docs.map((d, i) => <Row key={i} icon={d.status === "VALID" ? "card" : "warn"} tone={d.status === "VALID" ? "teal" : "amber"} title={t(`doc.${d.type}`)}
          extra={<Meta items={[d.issued_date && t("doc.issued", { d: d.issued_date }), d.expired_date && t("doc.expires", { d: d.expired_date })]} />}
          right={<Pill icon={d.status === "VALID" ? "check" : "warn"} tone={d.status === "VALID" ? "teal" : "amber"}>{t(`doc.${d.status}`)}</Pill>} />)}
      </div>
    </Panel>
  );
}

/** The citizen's own view: the same panels, in the same order. */
export function Detail({ d }: { d: Profile }) {
  return (
    <>
      {(d.coverage || d.payments) && <ProgPanel cov={d.coverage ?? {}} payments={d.payments} />}
      <ShocksPanel shocks={d.shocks} />
      <IdentityPanel id={d.identity} />
    </>
  );
}
