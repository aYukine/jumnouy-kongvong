import { useRef } from "react";
import type { ScanOut } from "../api";
import { useSettings } from "../settings";
import { areaName, fmtLeft, useNow } from "../util";
import { activeCount, IdentityPanel, ProgPanel, ShocksPanel } from "./Coverage";
import { ApplicationsPanel, BusinessPanel, CivilPanels, ClinicalPanels, EducationPanel, FloodPanel, LostIdPanel, ResidencePanel, VehiclesPanel } from "./MorePanels";
import { Bang, Icon, PersonRow, Pill } from "./ui";

/** Priority: the score AND why. The facts are the same numbers the panels below show. */
function Priority({ r }: { r: ScanOut }) {
  const { t } = useSettings();
  if (r.score === undefined || !r.coverage) return null;
  const n = activeCount(r.coverage), total = Object.keys(r.coverage).length;
  const idBad = r.identity?.docs.some(d => d.status !== "VALID");
  return (
    <section className="panel prio">
      <span className={`score big ${r.level}`} style={{ "--p": r.score } as React.CSSProperties}><b>{r.score}</b></span>
      <div className="grow stack tight-stack">
        <div className="row"><strong className="ell grow">{t("priority")}: {t(`lv.${r.level}`)}</strong><Bang hint="scoring.why" title={t("priority")} /></div>
        <div className="row wrap tight">
          <Pill icon="shield" tone={n === total ? "teal" : "amber"}>{`${t("f.coverage")} ${n}/${total}`}</Pill>
          {r.shocks && <Pill icon="flood" tone={r.shocks.length ? "amber" : "grey"}>{`${t("shocks")} ${r.shocks.length}`}</Pill>}
          {r.identity && <Pill icon={idBad ? "warn" : "check"} tone={idBad ? "amber" : "teal"}>{t("idrisk")}</Pill>}
        </div>
      </div>
    </section>
  );
}

/** One screen layout for every institution type: only the panels the server sent appear, so each type sees its own slice. */
export function ResultView({ r }: { r: ScanOut }) {
  const { t, lang } = useSettings();
  const now = useNow();
  const left = new Date(r.share.expires_at).getTime() - now;
  const total = useRef(Math.max(1, left)).current;     // the bar shows how much of the visit remains
  const area = areaName(r.area, lang);
  return (
    <div className="stack">
      <div className="card stack">
        <PersonRow person={r.person} right={<Pill icon="clock" tone="brand">{fmtLeft(left)}</Pill>} />
        {r.photo && (
          <figure className="idface">
            <img src={r.photo} alt={t("photo.alt")} />
            <figcaption><strong>{t("photo.check")}</strong><Pill icon="warn" tone="amber">{t("photo.mock")}</Pill></figcaption>
          </figure>
        )}
        <div className="qr-timer" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%` }} /></div>
        <div className="row wrap tight">
          <Pill icon="shield" tone="grey">{`${r.institution.ministry} · ${t(`kind.${r.kind}`)}`}</Pill>
          {area && <Pill icon="map" tone="grey">{area}</Pill>}
          {!!r.households && <Pill icon="family" tone="grey">{`${t("households")} ${r.households}`}</Pill>}
          <span className="grow" /><Bang hint="res.why" />
        </div>
      </div>
      <Priority r={r} />
      {(r.coverage || r.payments) && <ProgPanel cov={r.coverage ?? {}} payments={r.payments} />}
      <ShocksPanel shocks={r.shocks} referrals={r.referrals} />
      <IdentityPanel id={r.identity} />
      <FloodPanel r={r} />
      <ApplicationsPanel r={r} />
      <ClinicalPanels r={r} />
      <EducationPanel r={r} />
      <BusinessPanel r={r} />
      <VehiclesPanel r={r} />
      <ResidencePanel r={r} />
      <CivilPanels r={r} />
      <LostIdPanel r={r} />
      {!Object.keys(r).some(k => ["coverage", "shocks", "identity", "payments", "flood", "applications", "clinical", "education", "business", "vehicles", "residences", "civil", "lostid"].includes(k)) && <div className="empty"><Icon n="log" /><p>{t("none")}</p></div>}
    </div>
  );
}
