import { useNavigate } from "react-router";
import { ApiError, useScan } from "../../api";
import { lazy, Suspense } from "react";
import { Spinner } from "../../components/ui";
const Scanner = lazy(() => import("../../components/Scanner").then(m => ({ default: m.Scanner })));
import { Head, Icon } from "../../components/ui";
import { useScanResult } from "../../scan";
import { useSettings } from "../../settings";
import { useSheet } from "../../sheet";

export default function Scan() {
  const { t } = useSettings();
  const nav = useNavigate();
  const { toast } = useSheet();
  const { setResult } = useScanResult();
  const scan = useScan();
  return (
    <>
      <Head title={t("scan.title")} line={t("scan.open.line")} />
      <div className="stack">
        <Suspense fallback={<Spinner />}><Scanner busy={scan.isPending} onCode={code =>
          scan.mutate(code, {
            onSuccess: r => { setResult(r); nav("/result", { replace: true }); },
            onError: e => { const k = `err.${(e as ApiError).code}`; toast(t(k) === k ? t("error") : t(k)); },
          })} /></Suspense>
        <button className="btn btn-ghost btn-block" onClick={() => nav("/")}><Icon n="back" />{t("cancel")}</button>
      </div>
    </>
  );
}
