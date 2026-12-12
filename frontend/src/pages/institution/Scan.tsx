import { useNavigate } from "react-router";
import { ApiError, useApproval, useScan, useScanData } from "../../api";
import { lazy, Suspense, useEffect, useState } from "react";
import { Spinner } from "../../components/ui";
const Scanner = lazy(() => import("../../components/Scanner").then(m => ({ default: m.Scanner })));
import { Head, Icon } from "../../components/ui";
import { useScanResult } from "../../scan";
import { useSettings } from "../../settings";
import { useSheet } from "../../sheet";

/** Scan, then wait for the citizen. The data is requested only after they approve. */
export default function Scan() {
  const { t } = useSettings();
  const nav = useNavigate();
  const { toast } = useSheet();
  const { setResult } = useScanResult();
  const scan = useScan();
  const data = useScanData();
  const [visit, setVisit] = useState<string>();
  const approval = useApproval(visit);
  const status = approval.data?.status;
  const refused = !!visit && (status === "denied" || status === "ended" || approval.isError);

  const fail = (e: unknown) => { const k = `err.${(e as ApiError).code}`; toast(t(k) === k ? t("error") : t(k)); setVisit(undefined); };
  const load = data.mutate;
  useEffect(() => {
    if (status !== "approved" || !visit) return;
    load(visit, { onSuccess: r => { setResult(r); nav("/result", { replace: true }); }, onError: fail });
  }, [status, visit, load]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <Head title={t("scan.title")} line={t("scan.open.line")} />
      <div className="stack">
        {!visit && <Suspense fallback={<Spinner />}><Scanner busy={scan.isPending} onCode={code =>
          scan.mutate(code, { onSuccess: r => setVisit(r.share.id), onError: fail })} /></Suspense>}
        {visit && !refused && <div className="empty" role="status"><Spinner /><p>{t("ask.wait")}</p></div>}
        {refused && (
          <>
            <div className="empty" role="alert"><Icon n="x" /><p>{t("err.not_approved")}</p></div>
            <button className="btn btn-block" onClick={() => setVisit(undefined)}><Icon n="scan" />{t("res.next")}</button>
          </>
        )}
        <button className="btn btn-ghost btn-block" onClick={() => nav("/")}><Icon n="back" />{t("cancel")}</button>
      </div>
    </>
  );
}
