import { useState } from "react";
import { PROGRAMMES, useCases, useSeed, type Profile } from "../api";
import { Detail } from "../components/Coverage";
import { HScroll } from "../components/HScroll";
import { Avatar, Bang, ErrorView, Head, Icon, Pill, Spinner } from "../components/ui";
import { EV_ICON } from "../constants";
import { pname } from "../person";
import { useSettings } from "../settings";
import { useSheet } from "../sheet";

const FILTERS = [["all", "all", null], ["high", "lv.high", "warn"], ["FLOOD", "ev.FLOOD", "flood"], ["JOB_LOSS", "ev.JOB_LOSS", "job"], ["RETURNEE", "ev.RETURNEE", "return"]] as const;

function Row({ d, onOpen }: { d: Profile; onOpen(): void }) {
  const { t, lang } = useSettings();
  const sh = d.shocks?.[0];
  return (
    <button className="case" onClick={onOpen}>
      <span className={`score ${d.level}`} style={{ "--p": d.score } as React.CSSProperties}><b>{d.score}</b></span>
      <span className="grow">
        <span className="ell strong block">{pname(d.person, lang)}</span>
        <span className="row tight">
          {sh && <Pill icon={EV_ICON[sh.type] ?? "other"} tone="grey">{t(`ev.${sh.type}`)}</Pill>}
          <span className="dots">{PROGRAMMES.map(c => { const s = d.coverage?.[c].status; return <i key={c} className={s === "ELIGIBLE" ? "teal" : s === "PENDING" ? "amber" : ""} />; })}</span>
        </span>
      </span>
      <Pill icon={d.level === "high" ? "warn" : "clock"} tone={d.level === "high" ? "amber" : "grey"}>{t(`lv.${d.level}`)}</Pill>
    </button>
  );
}

export default function Cases() {
  const { t, lang } = useSettings();
  const { open, toast } = useSheet();
  const q = useCases();
  const seed = useSeed();
  const [filter, setFilter] = useState("all");
  const title = t("tab.cases"), line = t("cases.line");
  const extra = <Bang hint="scoring.why" title={t("priority")} />;

  if (q.isLoading) return <><Head title={title} line={line} extra={extra} /><Spinner /></>;
  if (q.isError) return <ErrorView onRetry={() => q.refetch()} />;
  const all = q.data ?? [];
  const enroll = (
    <div className="row center">
      <button className="chip" disabled={seed.isPending} onClick={() => seed.mutate(undefined, { onSuccess: r => toast(t("enrolled", { n: r.enrolled })) })}><Icon n="plus" className="sm" />{t("enroll")}</button>
      <Bang hint="enroll.why" title={t("enroll")} />
    </div>
  );
  if (!all.length) return <><Head title={title} line={line} /><div className="empty"><Icon n="cases" /><p>{t("cases.empty")}</p>{enroll}</div></>;

  const rows = all.filter(d => filter === "all" || (filter === "high" ? d.level === "high" : d.shocks?.some(s => s.type === filter)));
  const n = (lv: string) => all.filter(d => d.level === lv).length;
  const detail = (d: Profile) => open(
    <>
      <div className="row"><Avatar person={d.person} />
        <div className="grow"><h2 className="ell">{pname(d.person, lang)}</h2><div className="small muted">{d.person.id}{d.area ? ` · ${lang === "km" ? d.area.kh || d.area.en : d.area.en || d.area.kh}` : ""}</div></div>
        <span className={`score ${d.level}`} style={{ "--p": d.score } as React.CSSProperties}><b>{d.score}</b></span></div>
      <div className="stack"><Detail d={d} /></div>
    </>);

  return (
    <>
      <Head title={title} line={line} extra={extra} />
      <div className="stack">
        <div className="kpis">
          <div className="kpi"><b>{all.length}</b><span>{t("total")}</span></div>
          <div className="kpi amber"><b>{n("high")}</b><span>{t("lv.high")}</span></div>
          <div className="kpi teal"><b>{n("mid")}</b><span>{t("lv.mid")}</span></div>
        </div>
        <HScroll>
          {FILTERS.map(([k, lab, icon]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{icon && <Icon n={icon} className="sm" />}{t(lab)}</button>)}
        </HScroll>
        <div className="stack">{rows.map(d => <Row key={d.person.id} d={d} onOpen={() => detail(d)} />)}</div>
        {enroll}
      </div>
    </>
  );
}
