import { ApiError, useClinic, useDirectory, useRevoke } from "../api";
import { ConsentCard } from "../components/ConsentCard";
import { HintCard, ProgGrid } from "../components/Coverage";
import { PickerView } from "../components/Picker";
import { ST } from "../constants";
import { ErrorView, Head, Icon, PersonRow, Pill, Section, Spinner } from "../components/ui";
import { usePerson } from "../person";
import { useT } from "../settings";

export default function Clinic() {
  const t = useT();
  const { cpid, setCpid } = usePerson();
  const dir = useDirectory();
  const q = useClinic(cpid);
  const revoke = useRevoke();
  const title = t("tab.clinic"), line = t("clinic.line");

  if (!cpid) return <PickerView kind="clinic" title={title} line={line} onPick={setCpid} />;
  const person = dir.data?.find(p => p.id === cpid) ?? { id: cpid };
  if (q.isLoading) return <><Head title={title} line={line} /><Spinner /></>;
  if (q.error instanceof ApiError && q.error.noConsent) return <ConsentCard kind="clinic" person={person} onSwitch={() => setCpid("")} />;
  if (q.isError || !q.data) return <ErrorView onRetry={() => q.refetch()} />;

  const d = q.data, hef = d.coverage.HEF;
  const [icon, tone] = ST[hef.status] ?? ST.UNKNOWN;
  return (
    <>
      <Head title={title} line={line} />
      <div className="stack">
        <div className="card"><PersonRow person={d.person} right={<button className="ibtn" onClick={() => setCpid("")} aria-label={t("switch")}><Icon n="back" /></button>} /></div>
        <div className={`prog banner ${tone}`}>
          <span className="big"><Icon n={icon} className="xl" /></span>
          <div className="grow"><div className="name">{t("prog.HEF")}</div><div className="st">{t(`st.${hef.status}`)}</div></div>
          <span className="tag">MOH</span>
        </div>
        <div className="row"><Pill icon="shield" tone="teal">{t("official")}</Pill><span className="grow" /><Pill icon="clock" tone="brand">{t("day1")}</Pill></div>
        <ProgGrid cov={d.coverage} />
        {d.hints.length > 0 && <><Section icon="bulb" title={t("suggestion")} why="suggest.why" />{d.hints.map(h => <HintCard key={h.code} h={h} />)}</>}
        <button className="btn btn-ghost btn-block" disabled={revoke.isPending} onClick={() => revoke.mutate({ person_id: cpid }, { onSuccess: () => setCpid("") })}><Icon n="x" />{t("revoke")}</button>
      </div>
    </>
  );
}
