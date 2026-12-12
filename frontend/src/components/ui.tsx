import type { ReactNode } from "react";
import { useSheet } from "../sheet";
import { useSettings, useT } from "../settings";
import { pname } from "../util";
import type { Person } from "../api";
import type { Tone } from "../constants";

export const Icon = ({ n, className = "" }: { n: string; className?: string }) => (
  <svg className={`ic ${className}`} aria-hidden="true"><use href={`#i-${n}`} /></svg>
);

export const Pill = ({ icon, children, tone = "" }: { icon: string; children: ReactNode; tone?: Tone }) => (
  <span className={`pill ${tone}`}><Icon n={icon} /><span className="ell">{children}</span></span>
);

/** The "!" hint: anything explanatory lives behind it, never on screen. */
export function Bang({ hint, title }: { hint: string; title?: string }) {
  const { open } = useSheet();
  const t = useT();
  return (
    <button className="bang" aria-label="!" onClick={e => {
      e.preventDefault(); e.stopPropagation();
      open(<>{title && <h2>{title}</h2>}<p>{t(hint)}</p></>);
    }}>!</button>
  );
}

export const Head = ({ title, line, extra }: { title: string; line: string; extra?: ReactNode }) => (
  <div className="page-head">
    <div className="row"><h1 className="grow wraps">{title}</h1>{extra}</div>
    <p className="line">{line}</p>
  </div>
);

export const Section = ({ icon, title, why }: { icon: string; title: string; why?: string }) => (
  <div className="sect"><Icon n={icon} /><span className="grow ell">{title}</span>{why && <Bang hint={why} />}</div>
);

export const Spinner = () => { const t = useT(); return <div className="spin" role="status" aria-label={t("loading")} />; };

export function ErrorView({ onRetry, detail }: { onRetry?: () => void; detail?: string }) {
  const t = useT();
  return (
    <div className="empty">
      <Icon n="warn" /><p>{t("error")}{detail ? ` · ${detail}` : ""}</p>
      {onRetry && <button className="btn btn-ghost" onClick={onRetry}>{t("retry")}</button>}
    </div>
  );
}

export function Avatar({ person }: { person: Person }) {
  const { lang } = useSettings();
  return <span className="avatar">{[...pname(person, lang)][0] ?? "?"}</span>;
}

export function PersonRow({ person, right, photo }: { person: Person; right?: ReactNode; photo?: string }) {
  const { lang } = useSettings();
  return (
    <div className="row">
      {photo ? <img className="avatar" src={photo} alt="" /> : <Avatar person={person} />}
      <div className="grow"><div className="ell strong">{pname(person, lang)}</div></div>
      {right}
    </div>
  );
}

/** A record's small facts (basis, dates) as one wrapping line. Internal record IDs are never shown. */
export const Meta = ({ items }: { items: (string | null | undefined | false)[] }) => {
  const list = items.filter(Boolean) as string[];
  return list.length ? <span className="small muted wraps">{list.join(" · ")}</span> : null;
};

/** Six digits, hidden. */
export function PinInput({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  return (
    <label className="input"><span>{label}</span>
      <input className="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value}
        onChange={e => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
    </label>
  );
}
