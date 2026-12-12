import { useMyLog, useShares, type LogEntry, type Share } from "../../api";
import { Bang, ErrorView, Head, Icon, Pill, Section, Spinner } from "../../components/ui";
import { ITEM_ICON, KIND_ICON } from "../../constants";
import { useSettings } from "../../settings";
import { fmtTime, iname, useNow } from "../../util";

function ShareItem({ s }: { s: Share }) {
  const { t, lang } = useSettings();
  const now = useNow(5000);
  const alive = s.active && new Date(s.expires_at).getTime() > now;
  const state = alive ? ["clock", "teal", t("log.open")] as const : s.active ? ["clock", "grey", t("qr.expired")] as const : ["x", "grey", t("qr.ended")] as const;
  return (
    <div className="card row">
      <Icon n="qr" className="lg" />
      <div className="grow">
        <div className="row tight wrap">{s.items.map(i => <span key={i} className="muted"><Icon n={ITEM_ICON[i]} className="sm" /></span>)}</div>
        <div className="ell strong">{s.bound_to ? iname(s.bound_to, lang) : t("qr.waiting")}</div>
        <div className="small muted ell">{fmtTime(s.created_at, lang)}</div>
      </div>
      <Pill icon={state[0]} tone={state[1]}>{state[2]}</Pill>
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
  const log = useMyLog();
  const shares = useShares();
  const title = t("tab.log"), line = t("log.line");
  const head = <Head title={title} line={line} extra={<Bang hint="log.why" />} />;
  if (log.isLoading || shares.isLoading) return <>{head}<Spinner /></>;
  if (log.isError || shares.isError || !log.data) return <ErrorView onRetry={() => { log.refetch(); shares.refetch(); }} />;
  return (
    <>
      {head}
      <div className="stack">
        <Section icon="qr" title={t("qr.title")} />
        {shares.data?.length ? shares.data.map(s => <ShareItem key={s.id} s={s} />) : <p className="muted">{t("none")}</p>}
        <Section icon="log" title={t("log.history")} />
        {log.data.entries.length ? log.data.entries.map((e, i) => <EntryItem key={i} e={e} />) : <div className="empty"><Icon n="log" /><p>{t("log.empty")}</p></div>}
      </div>
    </>
  );
}
