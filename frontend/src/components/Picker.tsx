import { useState } from "react";
import { useDirectory } from "../api";
import { EV_ICON } from "../constants";
import { pname } from "../person";
import { useSettings, useT } from "../settings";
import { Avatar, Bang, Head, Icon, Pill, Spinner, ErrorView } from "./ui";

/** Mock CamDigiKey sign-in / patient lookup. The list lives in its own scroll box. */
export function PickerView({ kind, title, line, onPick }: { kind: "family" | "clinic" | "log"; title: string; line: string; onPick(id: string): void }) {
  const t = useT();
  const { lang } = useSettings();
  const dir = useDirectory();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const rows = (dir.data ?? []).filter(p => !needle || `${p.name} ${p.name_kh ?? ""} ${p.id}`.toLowerCase().includes(needle));
  return (
    <div className="fill">
      <Head title={title} line={line} />
      <div className="stack">
        <div className="row"><Icon n="shield" className="lg" /><strong className="grow ell">{kind === "clinic" ? t("patient") : t("signin")}</strong><Bang hint="signin.why" /></div>
        <div className="pick">
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} />
          <div className="pick-list">
            {dir.isLoading ? <Spinner /> : dir.isError ? <ErrorView onRetry={() => dir.refetch()} /> : rows.map(p => (
              <button key={p.id} className="pick-row" onClick={() => onPick(p.id)}>
                <Avatar person={p} />
                <span className="grow"><span className="ell strong block">{pname(p, lang)}</span><span className="small muted ell block">{p.id}</span></span>
                <Pill icon={EV_ICON[p.event] ?? "other"} tone="grey">{t(`ev.${p.event}`)}</Pill>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
