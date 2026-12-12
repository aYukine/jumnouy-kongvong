import { useEffect } from "react";
import { Navigate, useNavigate } from "react-router";
import { useScanStatus } from "../../api";
import { Head, Icon } from "../../components/ui";
import { ResultView } from "../../components/ResultViews";
import { useScanResult } from "../../scan";
import { useSettings } from "../../settings";
import { useSheet } from "../../sheet";
import { iname } from "../../util";

/** Shows the scanned items only while the QR is alive; wipes itself when it ends, expires, or the citizen ends it. */
export default function Result() {
  const { t, lang } = useSettings();
  const nav = useNavigate();
  const { toast } = useSheet();
  const { result, setResult } = useScanResult();
  const status = useScanStatus(result?.share.id);
  const over = !!result && (status.isError || status.data?.active === false);
  useEffect(() => { if (over) { setResult(null); toast(t("res.ended")); } }, [over, setResult, toast, t]);
  if (!result) return <Navigate to="/" replace />;
  return (
    <>
      <Head title={iname(result.institution, lang)} line={t("scan.open.line")} />
      <div className="stack">
        <ResultView r={result} />
        <button className="btn btn-block" onClick={() => { setResult(null); nav("/scan"); }}><Icon n="scan" />{t("res.next")}</button>
        <button className="btn btn-ghost btn-block" onClick={() => { setResult(null); nav("/"); }}><Icon n="check" />{t("close")}</button>
      </div>
    </>
  );
}
