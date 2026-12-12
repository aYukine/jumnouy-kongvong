import { useState } from "react";
import { useNavigate } from "react-router";
import { ITEMS, useCreateShare, type ItemName } from "../../api";
import { Bang, Head, Icon } from "../../components/ui";
import { ITEM_ICON } from "../../constants";
import { useSettings } from "../../settings";
import { useSheet } from "../../sheet";
import { itemLabel } from "../../util";

const MINUTES = [5, 15, 60] as const;

/** Pick exactly what to show and for how long, then make a QR for just that. Nothing is pre-selected. */
export default function Share() {
  const { t } = useSettings();
  const nav = useNavigate();
  const { toast } = useSheet();
  const create = useCreateShare();
  const [sel, setSel] = useState<Set<ItemName>>(new Set());
  const [mins, setMins] = useState<5 | 15 | 60>(15);
  const toggle = (i: ItemName) => setSel(s => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });
  return (
    <>
      <Head title={t("tab.share")} line={t("share.line")} extra={<Bang hint="share.why" title={t("tab.share")} />} />
      <div className="stack">
        <div className="fields">
          {ITEMS.map(i => (
            <button key={i} className="field" aria-pressed={sel.has(i)} onClick={() => toggle(i)}>
              <Icon n={ITEM_ICON[i]} /><span className="ell">{itemLabel(t, i)}</span><span className="ck"><Icon n="check" /></span>
            </button>
          ))}
        </div>
        <div className="row"><Icon n="clock" /><strong className="grow">{t("share.time")}</strong></div>
        <div className="row wrap">
          {MINUTES.map(m => <button key={m} className="chip" aria-pressed={mins === m} onClick={() => setMins(m)}>{m === 60 ? t("hour1") : t("mins", { n: m })}</button>)}
        </div>
        <button className="btn btn-block" disabled={sel.size === 0 || create.isPending}
          onClick={() => create.mutate({ items: [...sel], minutes: mins }, { onSuccess: () => nav("/"), onError: () => toast(t("error")) })}>
          <Icon n="qr" />{sel.size ? t("share.make") : t("share.pick")}
        </button>
      </div>
    </>
  );
}
