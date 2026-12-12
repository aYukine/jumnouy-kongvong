import type { IdCard as Card, Person } from "../api";
import { useT } from "../settings";

/** The person, laid out like their ID card. Values are shown exactly as the records hold them. */
export function IdCard({ person, card }: { person: Person; card: Card }) {
  const t = useT();
  const sex = card.gender === "M" || card.gender === "F" ? t(`sex.${card.gender}`) : card.gender;
  const rows = [["f.nid", card.number], ["chk.dob", card.dob], ["chk.gender", sex], ["chk.issued", card.issued], ["f.expires", card.expires]] as const;
  return (
    <article className="idcard">
      <header>{t("doc.NATIONAL_ID")}</header>
      <img src={card.photo} alt="" />
      <div className="idcard-info">
        <div className="idcard-kh">{person.name_kh}</div>
        <div className="idcard-en">{person.name}</div>
        <dl>
          {rows.map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{v || "—"}</dd></div>)}
        </dl>
      </div>
    </article>
  );
}
