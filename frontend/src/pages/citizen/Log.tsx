import { useEndAccess, useMyLog, type GrantRow, type LogEntry } from "../../api";
import { Bang, ErrorView, Head, Icon, Pill, Section, Spinner } from "../../components/ui";
import { KIND_ICON } from "../../constants";
import { useSettings } from "../../settings";
import { fmtClock, fmtTime, iname } from "../../util";

function GrantItem({ g }: { g: GrantRow }) {
  const { t, lang } = useSettings();
  return (
    <div className="card row">
      <Icon n={KIND_ICON[g.kind ?? ""] ?? "lock"} className="lg" />
      <div className="grow"><div className="ell strong">{iname(g, lang)}</div></div>
      <Pill icon="clock" tone="teal">{t("ends", { t: fmtClock(g.expires_at, lang) })}</Pill>
    </div>
  );
}

function EntryItem({ e }: { e: LogEntry }) {
  const { t, lang } = useSettings();
  return (
    <div className="card row">
      <Icon n={KIND_ICON[e.kind ?? ""] ?? "person"} className="lg" />
      <div className="grow">
        <div className="ell strong">{iname(e, lang)}</div>
        <div className="row tight wrap">{e.owners.map(o => <span key={o} className="tag">{o}</span>)}</div>
        <div className="small muted ell">{fmtTime(e.ts, lang)}</div>
      </div>
      {e.decision === "DENIED" ? <Pill icon="x" tone="amber">{t("denied")}</Pill> : <Pill icon="log" tone="grey">{t("times", { n: e.calls })}</Pill>}
    </div>
  );
}

export default function Log() {
  const { t } = useSettings();
  const q = useMyLog();
  const end = useEndAccess();
  const title = t("tab.log"), line = t("log.line");
  const head = <Head title={title} line={line} extra={<Bang hint="log.why" />} />;
  if (q.isLoading) return <>{head}<Spinner /></>;
  if (q.isError || !q.data) return <ErrorView onRetry={() => q.refetch()} />;
  const open = q.data.grants.filter(g => g.active);
  return (
    <>
      {head}
      <div className="stack">
        {open.length > 0 && (
          <>
            <Section icon="lock" title={t("log.open")} />
            {open.map(g => <GrantItem key={g.id} g={g} />)}
            <button className="btn btn-ghost btn-block" disabled={end.isPending} onClick={() => end.mutate()}><Icon n="x" />{t("log.end")}</button>
          </>
        )}
        <Section icon="log" title={t("log.history")} />
        {q.data.entries.length ? q.data.entries.map((e, i) => <EntryItem key={i} e={e} />) : <div className="empty"><Icon n="log" /><p>{t("log.empty")}</p></div>}
      </div>
    </>
  );
}
