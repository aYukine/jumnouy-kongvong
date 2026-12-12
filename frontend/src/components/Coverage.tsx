import { PROGRAMMES, type Coverage, type Hint, type Identity, type Profile, type ProgStatus, type Programme } from "../api";
import { EV_ICON, HINT_ICON, ST } from "../constants";
import { useT } from "../settings";
import { Bang, Icon, Pill, Section } from "./ui";

export function ProgCard({ code, d }: { code: Programme; d: ProgStatus }) {
  const t = useT();
  const [icon, tone] = ST[d.status] ?? ST.UNKNOWN;
  return (
    <div className={`prog ${tone}`}>
      <div className="row"><span className="big"><Icon n={icon} className="lg" /></span><span className="grow" /><span className="tag">{d.owner}</span></div>
      <div className="name ell">{t(`prog.${code}`)}</div>
      <div className="st ell">{t(`st.${d.status}`)}</div>
      <div className="meta row">
        {d.status !== "NONE" && <><Icon n={d.scope === "household" ? "family" : "person"} className="sm" /><span className="ell">{d.valid_until ?? ""}</span></>}
      </div>
    </div>
  );
}

const present = (cov: Coverage) => PROGRAMMES.filter(c => cov[c]);

export const ProgGrid = ({ cov }: { cov: Coverage }) => (
  <div className={`progs ${present(cov).length < 3 ? "few" : ""}`}>{present(cov).map(c => <ProgCard key={c} code={c} d={cov[c]!} />)}</div>
);

export function ProtBar({ cov }: { cov: Coverage }) {
  const list = present(cov);
  const n = list.filter(c => cov[c]!.status === "ELIGIBLE").length;
  return (
    <div className="row">
      <div className="bar grow" role="img" aria-label={`${n}/${list.length}`}>
        {list.map(c => <i key={c} className={cov[c]!.status === "ELIGIBLE" ? "teal" : cov[c]!.status === "PENDING" ? "amber" : ""} />)}
      </div>
      <strong>{n}/{list.length}</strong>
    </div>
  );
}

/** Big single-programme banner (e.g. HEF for a clinic, IDPoor for the planning office). */
export function StatusBanner({ code, d }: { code: Programme; d: ProgStatus }) {
  const t = useT();
  const [icon, tone] = ST[d.status] ?? ST.UNKNOWN;
  return (
    <div className={`prog banner ${tone}`}>
      <span className="big"><Icon n={icon} className="xl" /></span>
      <div className="grow"><div className="name">{t(`prog.${code}`)}</div><div className="st">{t(`st.${d.status}`)}</div></div>
      <span className="tag">{d.owner}</span>
    </div>
  );
}

export function HintCard({ h }: { h: Hint }) {
  const t = useT();
  return (
    <div className={`hint ${h.level}`}>
      <span className="hi"><Icon n={HINT_ICON[h.code] ?? "bulb"} /></span>
      <strong className="grow ell">{t(`h.${h.code}`)}</strong>
      {h.shock && <Pill icon={EV_ICON[h.shock] ?? "other"} tone="grey">{t(`ev.${h.shock}`)}</Pill>}
      <Bang hint={`h.${h.code}.why`} title={t(`h.${h.code}`)} />
    </div>
  );
}

const Locked = ({ f }: { f: string }) => { const t = useT(); return <div className="row"><Pill icon="lock" tone="grey">{`${t(`f.${f}`)} · ${t("locked")}`}</Pill></div>; };

function IdentityRow({ id }: { id: Identity }) {
  const t = useT();
  return (
    <>
      <Section icon="card" title={t("idrisk")} />
      <div className="row wrap">
        {id.docs.map((x, i) => (
          <Pill key={i} icon={x.status === "VALID" ? "check" : "warn"} tone={x.status === "VALID" ? "teal" : "amber"}>
            {`${t(`doc.${x.type}`)} · ${t(`doc.${x.status}`)}`}
          </Pill>
        ))}
      </div>
    </>
  );
}

/** Everything we can show about a profile, honouring which consent fields were granted. */
export function Detail({ d }: { d: Profile }) {
  const t = useT();
  const g = new Set(d.granted);
  return (
    <>
      {d.coverage && <><ProtBar cov={d.coverage} /><ProgGrid cov={d.coverage} /></>}
      {g.has("shock") ? (
        <>
          <Section icon="flood" title={t("shocks")} />
          <div className="row wrap">
            {d.shocks?.length ? d.shocks.map(s => <Pill key={s.id} icon={EV_ICON[s.type] ?? "other"} tone="amber">{`${t(`ev.${s.type}`)} · ${s.date}`}</Pill>)
              : <Pill icon="check" tone="grey">{t("none")}</Pill>}
          </div>
        </>
      ) : <Locked f="shock" />}
      {g.has("identity") && d.identity ? <IdentityRow id={d.identity} /> : <Locked f="identity" />}
      {d.hints.length > 0 && (
        <>
          <Section icon="bulb" title={t("suggestions")} why="suggest.why" />
          {d.hints.map(h => <HintCard key={h.code} h={h} />)}
        </>
      )}
    </>
  );
}
