import { lazy, Suspense } from "react";
import { useSession } from "../../api";
import { Head, Spinner } from "../../components/ui";
import { useSettings } from "../../settings";
import { pname } from "../../util";
const QrCard = lazy(() => import("../../components/QrCard").then(m => ({ default: m.QrCard })));

/** Citizen home: my rotating QR, front and centre. An institution scans it to see what its type is approved to see. */
export default function CitizenHome() {
  const { t, lang } = useSettings();
  const s = useSession().data;
  return (
    <>
      <Head title={s?.person ? pname(s.person, lang) : t("qr.title")} line={t("qr.line")} />
      <div className="stack"><Suspense fallback={<Spinner />}><QrCard /></Suspense></div>
    </>
  );
}
