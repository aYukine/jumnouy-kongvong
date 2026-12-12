import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useEndShare, type Share } from "../api";
import { ITEM_ICON } from "../constants";
import { useSettings } from "../settings";
import { fmtLeft, iname, itemLabel, useNow } from "../util";
import { Bang, Icon, Pill, Spinner } from "./ui";

/** One QR the citizen made. It carries an opaque token only (no name, no ID), black on white for any scanner. */
export function QrCard({ share }: { share: Share }) {
  const { t, lang } = useSettings();
  const end = useEndShare();
  const now = useNow();
  const [svg, setSvg] = useState("");
  const left = new Date(share.expires_at).getTime() - now;
  const total = Math.max(1, new Date(share.expires_at).getTime() - new Date(share.created_at).getTime());
  const alive = share.active && left > 0;

  useEffect(() => {
    if (!share.code) return;
    let live = true;
    QRCode.toString(share.code, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }).then(s => live && setSvg(s));
    return () => { live = false; };
  }, [share.code]);

  return (
    <div className={`qrcard ${alive ? "" : "dead"}`}>
      <div className="row"><Icon n="qr" className="lg" /><strong className="grow ell">{t("qr.title")}</strong><Bang hint="qr.why" title={t("qr.title")} /></div>
      <div className="row wrap">{share.items.map(i => <Pill key={i} icon={ITEM_ICON[i]} tone="brand">{itemLabel(t, i)}</Pill>)}</div>
      <div className="qr-box">{alive ? (svg ? <div className="qr-svg" dangerouslySetInnerHTML={{ __html: svg }} /> : <Spinner />) : <div className="qr-dead"><Icon n="lock" className="xl" /><b>{t("qr.expired")}</b></div>}</div>
      <div className="qr-timer" aria-hidden="true"><i style={{ width: `${alive ? Math.max(0, Math.min(100, (left / total) * 100)) : 0}%` }} /></div>
      <div className="row wrap">
        <Pill icon="clock" tone={alive ? "teal" : "grey"}>{alive ? t("qr.left", { t: fmtLeft(left) }) : t("qr.expired")}</Pill>
        {share.bound_to ? <Pill icon="check" tone="grey">{`${t("qr.scanned")} ${iname(share.bound_to, lang)}`}</Pill> : alive && <Pill icon="scan" tone="grey">{t("qr.waiting")}</Pill>}
      </div>
      {alive && <button className="btn btn-ghost btn-block" disabled={end.isPending} onClick={() => end.mutate(share.id)}><Icon n="x" />{t("qr.end")}</button>}
    </div>
  );
}
