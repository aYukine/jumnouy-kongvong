import { Link } from "react-router";
import Scene from "../components/Scene";
import TileArt from "../components/TileArt";
import { Bang } from "../components/ui";
import { useT } from "../settings";

const TILES = ["family", "clinic", "cases", "log"] as const;

export default function Home() {
  const t = useT();
  return (
    <div className="home">
      <div className="page-head"><h1>ឆ័ត្រ</h1><p className="line">{t("tagline")}</p></div>
      <div className="scene"><Scene /></div>
      <div className="tiles">
        {TILES.map((r, i) => (
          <div key={r} className={`tile t-${r}`} style={{ "--i": i } as React.CSSProperties}>
            <TileArt kind={r} />
            <Link to={`/${r}`} className="tile-main"><span className="tl ell">{t(`tab.${r}`)}</span></Link>
            <Bang hint={`home.${r}.why`} />
          </div>
        ))}
      </div>
    </div>
  );
}
