import { useState } from "react";
import { FIELDS, type FieldName, type Person, useGrant } from "../api";
import { FIELD_ICON } from "../constants";
import { useSheet } from "../sheet";
import { useT } from "../settings";
import { Bang, Head, Icon, Pill, PersonRow } from "./ui";

export function ConsentCard({ kind, person, onSwitch }: { kind: "family" | "clinic"; person: Person; onSwitch(): void }) {
  const t = useT();
  const { toast } = useSheet();
  const grant = useGrant();
  const clinic = kind === "clinic";
  const [on, setOn] = useState<Record<FieldName, boolean>>({ coverage: true, shock: true, identity: true, payment: true });
  const fields = clinic ? (["coverage"] as FieldName[]) : FIELDS;

  return (
    <>
      <Head title={t("consent")} line={t("consent.line")} />
      <div className="stack">
        <div className="card"><PersonRow person={person} right={<button className="ibtn" onClick={onSwitch} aria-label={t("switch")}><Icon n="back" /></button>} /></div>
        <div className="card stack">
          <div className="row">
            <Icon n="lock" className="lg" /><strong className="grow">{t("consent")}</strong>
            <Pill icon="clock" tone="brand">{clinic ? t("day1") : t("days", { n: 90 })}</Pill>
            <Bang hint={clinic ? "consent.clinic.why" : "consent.why"} title={t("consent")} />
          </div>
          <div className="fields">
            {fields.map(f => {
              const fixed = clinic || f === "coverage";
              return (
                <button key={f} className="field" aria-pressed={fixed || on[f]} disabled={fixed} onClick={() => setOn(s => ({ ...s, [f]: !s[f] }))}>
                  <Icon n={FIELD_ICON[f]} /><span className="ell">{t(`f.${f}`)}</span><span className="ck"><Icon n="check" /></span>
                </button>
              );
            })}
          </div>
          <button className="btn btn-block" disabled={grant.isPending}
            onClick={() => grant.mutate({ person_id: person.id, mode: clinic ? "clinic" : "self", fields: fields.filter(f => clinic || f === "coverage" || on[f]) }, { onError: () => toast(t("error")) })}>
            <Icon n="check" />{t("agree")}
          </button>
        </div>
      </div>
    </>
  );
}
