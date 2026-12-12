import { useMe, useMore } from "../../api";
import { Detail } from "../../components/Coverage";
import { AllSections } from "../../components/MorePanels";
import { ErrorView, Head, PersonRow, Pill, Spinner } from "../../components/ui";
import { useSettings } from "../../settings";
import { areaName } from "../../util";

/** My own record. The core panels load first; the rest of my data (applications, health, residence, ...) follows. */
export default function Info() {
  const { t, lang } = useSettings();
  const q = useMe();
  const more = useMore();
  const title = t("tab.info"), line = t("info.line");
  if (q.isLoading) return <><Head title={title} line={line} /><Spinner /></>;
  if (q.isError || !q.data) return <ErrorView onRetry={() => q.refetch()} />;
  const d = q.data, area = areaName(d.area, lang);
  return (
    <>
      <Head title={title} line={line} />
      <div className="stack">
        <div className="card stack"><PersonRow person={d.person} photo={d.photo} />{area && <div className="row wrap"><Pill icon="map" tone="grey">{area}</Pill></div>}</div>
        <Detail d={d} />
        {more.isLoading && <Spinner />}
        {more.isError && <ErrorView onRetry={() => more.refetch()} />}
        {more.data && <AllSections r={more.data} />}
      </div>
    </>
  );
}
