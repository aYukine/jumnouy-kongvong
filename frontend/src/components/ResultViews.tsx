import { useRef } from "react";
import type { Programme, ScanOut } from "../api";
import { EV_ICON, ITEM_ICON } from "../constants";
import { useSettings } from "../settings";
import { areaName, fmtLeft, itemLabel, useNow } from "../util";
import { HintCard, ProgGrid, ProtBar, StatusBanner } from "./Coverage";
import { Bang, Icon, PersonRow, Pill, Section } from "./ui";

/** One screen per institution TYPE. Whatever the server did not send for this type (or the citizen did not allow) is never shown. */
const Hints = ({ r }: { r: ScanOut }) => {
  const { t } = useSettings();
  return r.hints.length ? <><Section icon="bulb" title={t("suggestions")} why="suggest.why" />{r.hints.map(h => <HintCard key={h.code} h={h} />)}</> : null;
};

function Shocks({ r }: { r: ScanOut }) {
  const { t } = useSettings();
  if (!r.shocks) return null;
  return (
    <>
      <Section icon="flood" title={t("shocks")} />
      <div className="row wrap">{r.shocks.length ? r.shocks.map(s => <Pill key={s.id} icon={EV_ICON[s.type] ?? "other"} tone="amber">{`${t(`ev.${s.type}`)} · ${s.date}`}</Pill>) : <Pill icon="check" tone="grey">{t("none")}</Pill>}</div>
    </>
  );
}

function Referrals({ r }: { r: ScanOut }) {
  const { t } = useSettings();
  if (!r.referrals?.length) return null;
  return (
    <>
      <Section icon="cases" title={t("referrals")} />
      <div className="row wrap">{r.referrals.map((x, i) => <Pill key={i} icon="check" tone="grey">{t(`ref.${x.status}`)}</Pill>)}</div>
    </>
  );
}

function Docs({ r }: { r: ScanOut }) {
  const { t } = useSettings();
  if (!r.identity) return null;
  return (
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
  );
}

function Payments({ r }: { r: ScanOut }) {
  const { t } = useSettings();
  if (!r.payments) return null;
  return (
    <>
      <Section icon="pay" title={t("payments")} />
      <div className="row wrap">{r.payments.length ? r.payments.map((p, i) => <Pill key={i} icon="pay" tone={p.status === "PAID" ? "teal" : "amber"}>{`${p.program} · ${t(`pay.${p.status}`)}`}</Pill>) : <Pill icon="minus" tone="grey">{t("none")}</Pill>}</div>
    </>
  );
}

export function ResultView({ r }: { r: ScanOut }) {
  const { t, lang } = useSettings();
  const now = useNow();
  const left = new Date(r.share.expires_at).getTime() - now;
  const total = useRef(Math.max(1, left)).current;     // the bar shows how much of the lifeline remains
  const cov = r.coverage ?? {};
  const banner = (code: Programme) => (cov[code] ? <StatusBanner code={code} d={cov[code]!} /> : null);
  const area = areaName(r.area, lang);
  const ring = r.score === undefined ? null : <span className={`score ${r.level}`} style={{ "--p": r.score } as React.CSSProperties}><b>{r.score}</b></span>;
  return (
    <div className="stack">
      <div className="card stack">
        <PersonRow person={r.person} right={ring} />
        <div className="row wrap">
          <Pill icon="shield" tone="brand">{`${r.institution.ministry} · ${t(`kind.${r.kind}`)}`}</Pill>
          {area && <Pill icon="map" tone="grey">{area}</Pill>}
          {!!r.households && <Pill icon="family" tone="grey">{`${t("households")} ${r.households}`}</Pill>}
        </div>
        <div className="row wrap">{r.share.items.map(i => <Pill key={i} icon={ITEM_ICON[i]} tone="grey">{itemLabel(t, i)}</Pill>)}</div>
      </div>
      <div className="stack tight-stack">
        <div className="row"><Pill icon="shield" tone="teal">{t("official")}</Pill><Pill icon="clock" tone="brand">{t("res.left", { t: fmtLeft(left) })}</Pill><span className="grow" /><Bang hint="res.why" /></div>
        <div className="qr-timer" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%` }} /></div>
      </div>

      {r.kind === "clinic" && <>{banner("HEF")}{cov.IDPOOR && <ProgGrid cov={{ IDPOOR: cov.IDPOOR }} />}<Hints r={r} /></>}
      {r.kind === "planning" && <>{banner("IDPOOR")}<Shocks r={r} /><Referrals r={r} /><Hints r={r} /></>}
      {r.kind === "nssf" && <>{banner("NSSF")}<Payments r={r} /><Hints r={r} /></>}
      {r.kind === "identity" && <><Docs r={r} /><Hints r={r} /></>}
      {r.kind === "social" && <>{r.coverage && <><ProtBar cov={cov} /><ProgGrid cov={cov} /></>}<Shocks r={r} /><Referrals r={r} /><Docs r={r} /><Payments r={r} /><Hints r={r} /></>}
    </div>
  );
}
