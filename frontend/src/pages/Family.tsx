import { ApiError, useDirectory, useProfile, useRevoke } from "../api";
import { ConsentCard } from "../components/ConsentCard";
import { Detail } from "../components/Coverage";
import { PickerView } from "../components/Picker";
import { ErrorView, Head, Icon, PersonRow, Pill, Spinner } from "../components/ui";
import { usePerson } from "../person";
import { useSettings } from "../settings";

export default function Family() {
  const { t, lang } = useSettings();
  const { pid, setPid } = usePerson();
  const dir = useDirectory();
  const q = useProfile(pid);
  const revoke = useRevoke();
  const title = t("tab.family"), line = t("family.line");

  if (!pid) return <PickerView kind="family" title={title} line={line} onPick={setPid} />;
  const person = dir.data?.find(p => p.id === pid) ?? { id: pid };
  if (q.isLoading) return <><Head title={title} line={line} /><Spinner /></>;
  if (q.error instanceof ApiError && q.error.noConsent) return <ConsentCard kind="family" person={person} onSwitch={() => setPid("")} />;
  if (q.isError || !q.data) return <ErrorView onRetry={() => q.refetch()} detail={(q.error as ApiError | null)?.detail} />;

  const d = q.data;
  const area = d.area && (lang === "km" ? d.area.kh || d.area.en : d.area.en || d.area.kh);
  return (
    <>
      <Head title={title} line={line} />
      <div className="stack">
        <div className="card stack">
          <PersonRow person={d.person} right={<button className="ibtn" onClick={() => setPid("")} aria-label={t("switch")}><Icon n="back" /></button>} />
          <div className="row wrap">{area && <Pill icon="map" tone="grey">{area}</Pill>}<Pill icon="shield" tone="teal">{t("consent")}</Pill></div>
        </div>
        <Detail d={d} />
        <button className="btn btn-ghost btn-block" disabled={revoke.isPending} onClick={() => revoke.mutate({ person_id: pid })}><Icon n="x" />{t("revoke")}</button>
      </div>
    </>
  );
}
