import { Link } from "react-router";
import Scene from "../components/Scene";
import { Bang, Icon } from "../components/ui";
import { useT } from "../settings";

const TILES = [["family", "family"], ["clinic", "clinic"], ["cases", "cases"], ["log", "log"]] as const;

export default function Home() {
  const t = useT();
  return (
    <div className="home">
      <div className="page-head"><h1>ឆ័ត្រ</h1><p className="line">{t("tagline")}</p></div>
      <div className="scene"><Scene /></div>
      <div className="tiles">
        {TILES.map(([r, icon], i) => (
          <div key={r} className={`tile t-${r}`} style={{ "--i": i } as React.CSSProperties}>
            <Link to={`/${r}`} className="tile-main"><span className="ti"><Icon n={icon} className="lg" /></span><span className="tl ell">{t(`tab.${r}`)}</span></Link>
            <Bang hint={`home.${r}.why`} />
          </div>
        ))}
      </div>
    </div>
  );
}
