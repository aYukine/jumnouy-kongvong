import { Link, NavLink, Outlet, useLocation } from "react-router";
import { PALETTES, useSettings, type Palette } from "../settings";
import { useSheet } from "../sheet";
import { Icon } from "./ui";

const TABS = [["home", "home"], ["family", "family"], ["clinic", "clinic"], ["cases", "cases"], ["log", "log"]] as const;

function Tabs({ className }: { className?: string }) {
  const { t } = useSettings();
  return (
    <nav className={`tabs ${className ?? ""}`} aria-label="main">
      {TABS.map(([r, icon]) => (
        <NavLink key={r} to={r === "home" ? "/" : `/${r}`} end className="tab"><Icon n={icon} /><span>{t(`tab.${r}`)}</span></NavLink>
      ))}
    </nav>
  );
}

function PaletteSheet() {
  const { t, palette, setPalette } = useSettings();
  return (
    <>
      <h2>{t("theme")}</h2>
      <div className="pal">
        {(Object.keys(PALETTES) as Palette[]).map(k => (
          <div key={k} className="pal-item">
            <button style={{ background: PALETTES[k] }} aria-pressed={palette === k} aria-label={t(`pal.${k}`)} onClick={() => setPalette(k)} />
            <span className="small muted">{t(`pal.${k}`)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Install, language, light/dark, palette. Top-right on desktop, in the bottom dock on phones. */
function Toolbar({ dock }: { dock?: boolean }) {
  const { t, lang, toggleLang, theme, toggleTheme, appMode, install } = useSettings();
  const { open } = useSheet();
  return (
    <div className={`toolbar ${dock ? "dock-bar" : ""}`}>
      {!appMode && (
        <button className="btn-install" onClick={async () => {
          if ((await install()) === "manual") open(<><h2>{t("install")}</h2><p>{t("install.manual")}</p></>);
        }}><Icon n="install" /><span>{t("install")}</span></button>
      )}
      <span className="grow" />
      <button className="ibtn" onClick={toggleLang} aria-label="language"><span className="langtxt">{lang === "km" ? "EN" : "ខ្មែរ"}</span></button>
      <button className="ibtn" onClick={toggleTheme} aria-label="theme"><Icon n={theme === "dark" ? "sun" : "moon"} /></button>
      <button className="ibtn" onClick={() => open(<PaletteSheet />)} aria-label="palette"><Icon n="palette" /></button>
    </div>
  );
}

export default function Layout() {
  const { bottom } = useSettings();
  const { pathname } = useLocation();
  return (
    <div id="app" className={bottom ? "layout-bottom" : "layout-top"}>
      <header className="top">
        <Link className="brand" to="/" aria-label="ឆ័ត្រ"><img src="/icons/logo.svg" alt="" width="36" height="36" /><span className="brand-name">ឆ័ត្រ</span></Link>
        {!bottom && <Toolbar />}
      </header>
      {!bottom && <Tabs className="tabs-top" />}
      <main id="view"><div className="page" key={pathname}><Outlet /></div></main>
      {bottom && <div className="dock"><Toolbar dock /><Tabs /></div>}
    </div>
  );
}
