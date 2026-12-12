import { useRef } from "react";
import type { ScanOut } from "../api";
import { EV_ICON, ITEM_ICON } from "../constants";
import { useSettings } from "../settings";
import { areaName, fmtLeft, itemLabel, useNow } from "../util";
import { ProgGrid } from "./Coverage";
import { Bang, Icon, PersonRow, Pill, Section } from "./ui";

/** What the institution sees: exactly the items the citizen chose for this QR, plus a live lifeline. */
export function ResultView({ r }: { r: ScanOut }) {
  const { t, lang } = useSettings();
  const now = useNow();
  const left = new Date(r.share.expires_at).getTime() - now;
  const total = useRef(Math.max(1, left)).current;     // the bar shows how much of the lifeline remains
  const area = areaName(r.area, lang);
  return (
    <div className="stack">
      <div className="card stack">
        <PersonRow person={r.person} />
        <div className="row wrap">{r.share.items.map(i => <Pill key={i} icon={ITEM_ICON[i]} tone="brand">{itemLabel(t, i)}</Pill>)}{area && <Pill icon="map" tone="grey">{area}</Pill>}</div>
      </div>
      <div className="stack tight-stack">
        <div className="row"><Pill icon="shield" tone="teal">{t("official")}</Pill><Pill icon="clock" tone="brand">{t("res.left", { t: fmtLeft(left) })}</Pill><span className="grow" /><Bang hint="res.why" /></div>
        <div className="qr-timer" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%` }} /></div>
      </div>

      {r.coverage && <ProgGrid cov={r.coverage} />}
      {r.shocks && (
        <>
          <Section icon="flood" title={t("shocks")} />
          <div className="row wrap">{r.shocks.length ? r.shocks.map(s => <Pill key={s.id} icon={EV_ICON[s.type] ?? "other"} tone="amber">{`${t(`ev.${s.type}`)} · ${s.date}`}</Pill>) : <Pill icon="check" tone="grey">{t("none")}</Pill>}</div>
        </>
      )}
      {r.identity && (
        <>
          <Section icon="card" title={t("idrisk")} />
          <div className="stack">
            {r.identity.person_status && <div className="row"><Pill icon={r.identity.person_status === "VERIFIED" ? "check" : "warn"} tone={r.identity.person_status === "VERIFIED" ? "teal" : "amber"}>{t(`idstat.${r.identity.person_status}`)}</Pill></div>}
            {r.identity.docs.map((d, i) => (
              <div key={i} className="card row"><Icon n="card" className="lg" /><strong className="grow ell">{t(`doc.${d.type}`)}</strong>
                <Pill icon={d.status === "VALID" ? "check" : "warn"} tone={d.status === "VALID" ? "teal" : "amber"}>{t(`doc.${d.status}`)}</Pill></div>
            ))}
          </div>
        </>
      )}
      {r.payments && (
        <>
          <Section icon="pay" title={t("payments")} />
          <div className="row wrap">{r.payments.length ? r.payments.map((p, i) => <Pill key={i} icon="pay" tone={p.status === "PAID" ? "teal" : "amber"}>{`${p.program} · ${t(`pay.${p.status}`)}`}</Pill>) : <Pill icon="minus" tone="grey">{t("none")}</Pill>}</div>
        </>
      )}
    </div>
  );
}
