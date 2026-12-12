import { useAudit, useDirectory, type AuditEntry, type ConsentRow } from "../api";
import { PickerView } from "../components/Picker";
import { Bang, ErrorView, Head, Icon, PersonRow, Pill, Section, Spinner } from "../components/ui";
import { FIELD_ICON, type Tone } from "../constants";
import { fmtTime, usePerson } from "../person";
import { useSettings } from "../settings";

const ACTOR_ICON: Record<string, string> = { citizen: "person", clinic: "clinic", caseworker: "cases" };

function ConsentItem({ c }: { c: ConsentRow }) {
  const { t, lang } = useSettings();
  const st: [string, Tone, string] = c.active ? ["check", "teal", t("active")] : c.revoked_at ? ["x", "grey", t("revoked")] : ["clock", "grey", t("expired")];
  return (
    <div className="card row">
      <Icon n="lock" />
      <div className="grow">
        <div className="ell strong">{t(`mode.${c.mode}`)}</div>
        <div className="row tight">{c.fields.map(f => <span key={f} className="muted" title={t(`f.${f}`)}><Icon n={FIELD_ICON[f]} className="sm" /></span>)}</div>
        <div className="small muted ell">{fmtTime(c.created_at, lang)}</div>
      </div>
      <Pill icon={st[0]} tone={st[1]}>{st[2]}</Pill>
    </div>
  );
}

function EntryItem({ e }: { e: AuditEntry }) {
  const { t, lang } = useSettings();
  return (
    <div className="card row">
      <Icon n={ACTOR_ICON[e.actor] ?? "person"} className="lg" />
      <div className="grow">
        <div className="row tight wrap"><strong>{t(`actor.${e.actor}`)}</strong>{e.owners.map(o => <span key={o} className="tag">{o}</span>)}</div>
        <div className="small muted ell">{fmtTime(e.ts, lang)}</div>
      </div>
      {e.decision === "DENIED" ? <Pill icon="x" tone="amber">{t("denied")}</Pill> : <Pill icon="log" tone="grey">{t("times", { n: e.calls })}</Pill>}
    </div>
  );
}

export default function Log() {
  const { t } = useSettings();
  const { pid, setPid } = usePerson();
  const dir = useDirectory();
  const q = useAudit(pid);
  const title = t("tab.log"), line = t("log.line");
  if (!pid) return <PickerView kind="log" title={title} line={line} onPick={setPid} />;
  const person = dir.data?.find(p => p.id === pid) ?? { id: pid };
  if (q.isLoading) return <><Head title={title} line={line} extra={<Bang hint="log.why" />} /><Spinner /></>;
  if (q.isError || !q.data) return <ErrorView onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <>
      <Head title={title} line={line} extra={<Bang hint="log.why" />} />
      <div className="stack">
        <div className="card"><PersonRow person={person} right={<button className="ibtn" onClick={() => setPid("")} aria-label={t("switch")}><Icon n="back" /></button>} /></div>
        <Section icon="lock" title={t("history")} />
        {d.consents.length ? d.consents.map(c => <ConsentItem key={c.id} c={c} />) : <p className="muted">{t("none")}</p>}
        <Section icon="log" title={t("tab.log")} />
        {d.entries.length ? d.entries.map((e, i) => <EntryItem key={i} e={e} />) : <div className="empty"><Icon n="log" /><p>{t("log.empty")}</p></div>}
      </div>
    </>
  );
}
