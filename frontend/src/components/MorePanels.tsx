import type { Sections } from "../api";
import { useSettings } from "../settings";
import { areaName, fmtTime } from "../util";
import { Panel, Row } from "./Coverage";
import { Pill } from "./ui";
import type { Tone } from "../constants";

/** Panels for the sections only some institution types receive. Same Panel/Row layout as the core ones. */
const none = (t: (k: string) => string) => <Row icon="minus" title={t("none")} />;
const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : "");

export function EducationPanel({ r }: { r: Sections }) {
  const { t } = useSettings();
  if (!r.education) return null;
  const tone = (x: string): Tone => (x === "PASS" || x === "ENROLLED" ? "teal" : x === "FAIL" || x === "NOT_ENROLLED" ? "amber" : "grey");
  return (
    <Panel icon="book" title={t("p.education")} right={<Pill icon="check" tone="grey">{r.education.length}</Pill>}>
      <div className="lrows">
        {r.education.length ? r.education.map((e, i) => <Row key={i} icon="book" tone={tone(e.result)} title={t(`edu.${e.type}`)} sub={`${e.year}${e.grade ? ` · ${e.grade}` : ""}`}
          right={<Pill icon={tone(e.result) === "teal" ? "check" : "warn"} tone={tone(e.result)}>{t(`edr.${e.result}`)}</Pill>} />) : none(t)}
      </div>
    </Panel>
  );
}

export function ClinicalPanels({ r }: { r: Sections }) {
  const { t } = useSettings();
  const c = r.clinical;
  if (!c) return null;
  return (
    <>
      <Panel icon="pulse" title={t("p.clinical")}>
        <div className="lrows">
          {c.summaries.length ? c.summaries.map((x, i) => (
            <Row key={i} icon="pulse" tone="teal" title={day(x.date)}
              sub={[x.vaccination, x.allergies, x.blood_group].filter(Boolean).join(" · ") || t("cl.nodetail")}
              right={x.follow_up_on ? <Pill icon="clock" tone="amber">{t("cl.follow", { d: day(x.follow_up_on) })}</Pill> : undefined} />
          )) : none(t)}
        </div>
      </Panel>
      {(c.appointments.length > 0 || c.referrals.length > 0) && (
        <Panel icon="clock" title={t("p.appointments")}>
          <div className="lrows">
            {c.appointments.map((a, i) => <Row key={`a${i}`} icon="clock" tone={a.status === "BOOKED" ? "amber" : "grey"} title={fmtTime(a.time, "en").replace(/,.*$/, "")} sub={a.time.slice(11, 16)}
              right={<Pill icon={a.status === "BOOKED" ? "clock" : "check"} tone={a.status === "BOOKED" ? "amber" : "grey"}>{t(`ap.${a.status}`)}</Pill>} />)}
            {c.referrals.map((x, i) => <Row key={`r${i}`} icon="cases" title={t("referrals")} right={<Pill icon="check" tone="grey">{t(`rf.${x.status}`)}</Pill>} />)}
          </div>
        </Panel>
      )}
    </>
  );
}

export function BusinessPanel({ r }: { r: Sections }) {
  const { t, lang } = useSettings();
  if (!r.business) return null;
  const tone = (x: string): Tone => (x === "ACTIVE" ? "teal" : "amber");
  return (
    <Panel icon="store" title={t("p.business")} right={<Pill icon="check" tone="grey">{r.business.length}</Pill>}>
      {r.business.length ? r.business.map((b, i) => (
        <div key={i} className="lrows">
          <Row icon="store" tone={tone(b.status)} title={b.name} sub={lang === "km" ? b.activity_kh || b.activity_en : b.activity_en || b.activity_kh} right={<Pill icon={b.status === "ACTIVE" ? "check" : "warn"} tone={tone(b.status)}>{t(`bs.${b.status}`)}</Pill>} />
          {b.tax.map((x, j) => <Row key={`t${j}`} icon="pay" tone={tone(x.status)} title={t("biz.tax")} right={<Pill icon={x.status === "ACTIVE" ? "check" : "warn"} tone={tone(x.status)}>{t(`bs.${x.status}`)}</Pill>} />)}
          {b.patents.map((x, j) => <Row key={`p${j}`} icon="doc" tone={tone(x.status)} title={`${t("biz.patent")} ${x.year}`} sub={t("biz.until", { d: x.valid_until })} right={<Pill icon={x.status === "ACTIVE" ? "check" : "warn"} tone={tone(x.status)}>{t(`bs.${x.status}`)}</Pill>} />)}
        </div>
      )) : <div className="lrows">{none(t)}</div>}
    </Panel>
  );
}

export function VehiclesPanel({ r }: { r: Sections }) {
  const { t } = useSettings();
  if (!r.vehicles) return null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Panel icon="car" title={t("p.vehicles")} right={<Pill icon="check" tone="grey">{r.vehicles.length}</Pill>}>
      <div className="lrows">
        {r.vehicles.length ? r.vehicles.map((v, i) => {
          const bad = v.inspection === "BAD" || (!!v.inspection_expires && v.inspection_expires < today);
          return (
            <Row key={i} icon="car" tone={bad ? "amber" : "teal"} title={[v.brand, v.model].filter(Boolean).join(" ") || t(`ve.${v.type}`)} sub={[t(`ve.${v.type}`), v.plate].filter(Boolean).join(" · ")}
              extra={<>
                <Pill icon="check" tone="grey">{t(`vs.${v.status}`)}</Pill>
                {v.inspection && <Pill icon={bad ? "warn" : "check"} tone={bad ? "amber" : "teal"}>{`${t("insp.label")} ${t(`insp.${v.inspection}`)}${v.inspection_expires ? ` · ${v.inspection_expires}` : ""}`}</Pill>}
              </>} />
          );
        }) : none(t)}
      </div>
    </Panel>
  );
}

export function ResidencePanel({ r }: { r: Sections }) {
  const { t, lang } = useSettings();
  if (!r.residences) return null;
  return (
    <Panel icon="home" title={t("p.residence")}>
      <div className="lrows">
        {r.residences.length ? r.residences.map((x, i) => <Row key={i} icon="map" tone={x.status === "ACTIVE" ? "teal" : "grey"} title={areaName(x.area, lang) || x.area.id} sub={t("rs.since", { d: x.since })}
          right={<Pill icon={x.status === "ACTIVE" ? "check" : "minus"} tone={x.status === "ACTIVE" ? "teal" : "grey"}>{t(`rs.${x.status}`)}</Pill>} />) : none(t)}
      </div>
    </Panel>
  );
}

export function CivilPanels({ r }: { r: Sections }) {
  const { t } = useSettings();
  const c = r.civil;
  if (!c) return null;
  return (
    <>
      <Panel icon="family" title={t("p.civil")} right={<Pill icon="check" tone="grey">{c.records.length}</Pill>}>
        <div className="lrows">
          {c.records.length ? c.records.map((x, i) => <Row key={i} icon="doc" tone={x.status === "REGISTERED" ? "teal" : "amber"} title={t(`cv.${x.type}`)} sub={x.registered_on ?? ""}
            right={<Pill icon={x.status === "REGISTERED" ? "check" : "clock"} tone={x.status === "REGISTERED" ? "teal" : "amber"}>{t(`cvs.${x.status}`)}</Pill>} />) : none(t)}
        </div>
      </Panel>
      {c.births.length > 0 && (
        <Panel icon="heart" title={t("p.births")}>
          <div className="lrows">{c.births.map((b, i) => <Row key={i} icon="heart" tone="teal" title={b.birth_date} right={<Pill icon="check" tone="grey">{t(`bn.${b.status}`)}</Pill>} />)}</div>
        </Panel>
      )}
    </>
  );
}

export function LostIdPanel({ r }: { r: Sections }) {
  const { t } = useSettings();
  if (!r.lostid) return null;
  const open = (s: string) => s === "REPORTED" || s === "FORWARDED";
  return (
    <Panel icon="warn" title={t("p.lostid")} right={<Pill icon={r.lostid.some(x => open(x.status)) ? "warn" : "check"} tone={r.lostid.some(x => open(x.status)) ? "amber" : "grey"}>{r.lostid.length}</Pill>}>
      <div className="lrows">
        {r.lostid.length ? r.lostid.map((x, i) => <Row key={i} icon="warn" tone={open(x.status) ? "amber" : "grey"} title={x.reported_at}
          right={<Pill icon={x.status === "VERIFIED" ? "check" : "clock"} tone={open(x.status) ? "amber" : "grey"}>{t(`lr.${x.status}`)}</Pill>} />) : none(t)}
      </div>
    </Panel>
  );
}

/** The service counter: each application, its status, and whether the evidence it needs is already on record elsewhere. */
export function ApplicationsPanel({ r }: { r: Sections }) {
  const { t, lang } = useSettings();
  if (!r.applications) return null;
  const tone = (x: string): Tone => (x === "APPROVED" || x === "COMPLETED" ? "teal" : x === "REJECTED" ? "amber" : "grey");
  return (
    <Panel icon="doc" title={t("p.applications")} right={<Pill icon="check" tone="grey">{r.applications.length}</Pill>}>
      <div className="lrows">
        {r.applications.length ? r.applications.map((a, i) => (
          <Row key={i} icon="doc" tone={tone(a.status)} title={lang === "km" ? t(`svc.${a.type}`) : a.service} sub={lang === "km" ? `${a.service} · ${a.submitted_at}` : `${t(`svc.${a.type}`)} · ${a.submitted_at}`}
            extra={<>
              <Pill icon={tone(a.status) === "teal" ? "check" : a.status === "REJECTED" ? "x" : "clock"} tone={tone(a.status)}>{t(`as.${a.status}`)}</Pill>
              {a.evidence && a.evidence.found !== null && <Pill icon={a.evidence.found ? "check" : "warn"} tone={a.evidence.found ? "teal" : "amber"}>{a.evidence.found ? t("evd.found") : t("evd.missing")}</Pill>}
            </>} />
        )) : none(t)}
      </div>
    </Panel>
  );
}

export function FloodPanel({ r }: { r: Sections }) {
  const { t, lang } = useSettings();
  const f = r.flood;
  if (!f) return null;
  const active = f.alerts.length + f.incidents.length > 0;
  return (
    <Panel icon="flood" title={t("p.flood")} right={<Pill icon={active ? "warn" : "check"} tone={active ? "amber" : "teal"}>{active ? t("fl.active") : t("fl.calm")}</Pill>}>
      <div className="lrows">
        {f.area && <Row icon="map" title={areaName(f.area, lang) || f.area.id} />}
        {f.alerts.map((a, i) => <Row key={`a${i}`} icon="warn" tone="amber" title={a.title} sub={`${t("fl.alerts")} · ${a.starts_at}`} right={<Pill icon="warn" tone="amber">{t(`sev.${a.severity}`)}</Pill>} />)}
        {f.incidents.map((x, i) => <Row key={`i${i}`} icon="flood" tone="amber" title={t("fl.incidents")} right={<Pill icon="clock" tone="amber">{t(`inc.${x.status}`)}</Pill>} />)}
        {!f.area && none(t)}
      </div>
    </Panel>
  );
}

/** Every extra section, in the order a citizen reads it: what is in progress first, then records. */
export function AllSections({ r }: { r: Sections }) {
  return (
    <>
      <FloodPanel r={r} />
      <ApplicationsPanel r={r} />
      <LostIdPanel r={r} />
      <ResidencePanel r={r} />
      <CivilPanels r={r} />
      <ClinicalPanels r={r} />
      <EducationPanel r={r} />
      <BusinessPanel r={r} />
      <VehiclesPanel r={r} />
    </>
  );
}
