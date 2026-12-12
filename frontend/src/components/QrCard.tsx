import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { QR_REFRESH_MS, useQr } from "../api";
import { useSettings } from "../settings";
import { Bang, ErrorView, Icon, Spinner } from "./ui";

/** The citizen's rotating QR. It carries an opaque token only (no name, no ID), black on white for any scanner. */
export function QrCard() {
  const { t } = useSettings();
  const q = useQr();
  const [svg, setSvg] = useState("");
  const code = q.data?.code;
  useEffect(() => {
    if (!code) return;
    let live = true;
    QRCode.toString(code, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }).then(s => live && setSvg(s));
    return () => { live = false; };
  }, [code]);

  if (q.isError) return <ErrorView onRetry={() => q.refetch()} />;
  return (
    <div className="qrcard">
      <div className="row"><Icon n="qr" className="lg" /><strong className="grow ell">{t("qr.title")}</strong><Bang hint="qr.why" title={t("qr.title")} /></div>
      <div className="qr-box">{svg ? <div className="qr-svg" dangerouslySetInnerHTML={{ __html: svg }} /> : <Spinner />}</div>
      <div className="qr-timer rot" aria-hidden="true"><i key={q.dataUpdatedAt} style={{ animationDuration: `${QR_REFRESH_MS}ms` }} /></div>
    </div>
  );
}
