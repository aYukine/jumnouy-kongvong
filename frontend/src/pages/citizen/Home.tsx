import { Link } from "react-router";
import { useSession, useShares } from "../../api";
import { lazy, Suspense } from "react";
import { ErrorView, Head, Icon, Spinner } from "../../components/ui";
import { useSettings } from "../../settings";
import { pname } from "../../util";
const QrCard = lazy(() => import("../../components/QrCard").then(m => ({ default: m.QrCard })));

/** Citizen home: the QR(s) I made, live. Nothing is shown until I choose what to share. */
export default function CitizenHome() {
  const { t, lang } = useSettings();
  const s = useSession().data;
  const q = useShares();
  const head = <Head title={s?.person ? pname(s.person, lang) : t("qr.title")} line={t("qr.line")} />;
  if (q.isLoading) return <>{head}<Spinner /></>;
  if (q.isError) return <>{head}<ErrorView onRetry={() => q.refetch()} /></>;
  const active = (q.data ?? []).filter(x => x.active);
  return (
    <>
      {head}
      <div className="stack">
        {active.length === 0 ? (
          <div className="empty"><Icon n="qr" /><p>{t("qr.none")}</p><Link to="/share" className="btn"><Icon n="plus" />{t("qr.create")}</Link></div>
        ) : (
          <>
            <Suspense fallback={<Spinner />}>{active.map(x => <QrCard key={x.id} share={x} />)}</Suspense>
            <Link to="/share" className="btn btn-ghost btn-block"><Icon n="plus" />{t("qr.new")}</Link>
          </>
        )}
      </div>
    </>
  );
}
