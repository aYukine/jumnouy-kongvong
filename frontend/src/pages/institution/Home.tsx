import { Link } from "react-router";
import { useSession } from "../../api";
import TileArt from "../../components/TileArt";
import { Icon, Pill } from "../../components/ui";
import { KIND_ICON } from "../../constants";
import { useSettings } from "../../settings";
import { iname } from "../../util";

/** Institution home: just one thing to do. Open the scanner. */
export default function InstitutionHome() {
  const { t, lang } = useSettings();
  const inst = useSession().data?.institution;
  if (!inst) return null;
  return (
    <div className="home">
      <div className="page-head"><h1 className="ell">{iname(inst, lang)}</h1><p className="line">{t("scan.open.line")}</p></div>
      <div className="row wrap">
        <Pill icon={KIND_ICON[inst.kind] ?? "clinic"} tone="brand">{`${inst.ministry} · ${t(`kind.${inst.kind}`)}`}</Pill>
        {(lang === "km" ? inst.area_kh : inst.area_en) && <Pill icon="map" tone="grey">{lang === "km" ? inst.area_kh : inst.area_en}</Pill>}
      </div>
      <Link to="/scan" className="scan-tile">
        <TileArt kind="institution" fit />
        <span className="scan-label"><Icon n="scan" className="xl" /><span className="ell">{t("scan.open")}</span></span>
      </Link>
    </div>
  );
}
