import { Link } from "react-router";
import Scene from "../components/Scene";
import TileArt from "../components/TileArt";
import { Bang } from "../components/ui";
import { useT } from "../settings";

const TILES = [["citizen", "/login/citizen"], ["institution", "/login/institution"]] as const;

/** Signed-out home: two doors. Nothing about any person is loaded here. */
export default function Gateway() {
  const t = useT();
  return (
    <div className="home">
      <div className="page-head"><h1>{t("app.name")}</h1><p className="line">{t("tagline")}</p></div>
      <div className="scene"><Scene /></div>
      <div className="tiles two">
        {TILES.map(([kind, to], i) => (
          <div key={kind} className={`tile t-${kind}`} style={{ "--i": i } as React.CSSProperties}>
            <TileArt kind={kind} />
            <Link to={to} className="tile-main"><span className="tl ell">{t(`role.${kind}`)}</span></Link>
            <Bang hint={`gw.${kind}.why`} />
          </div>
        ))}
      </div>
    </div>
  );
}
