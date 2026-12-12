import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useLogout, useSession } from "../api";
import { useScanResult } from "../scan";
import { PALETTES, useSettings, type Palette } from "../settings";
import { useSheet } from "../sheet";
import { ApprovalPrompt } from "./ApprovalPrompt";
import { Icon } from "./ui";

const CITIZEN_TABS = [["/", "home", "home"], ["/info", "info", "person"], ["/log", "log", "log"]] as const;

function Tabs({ className }: { className?: string }) {
  const { t } = useSettings();
  return (
    <nav className={`tabs ${className ?? ""}`} aria-label="main">
      {CITIZEN_TABS.map(([to, key, icon]) => <NavLink key={to} to={to} end className="tab"><Icon n={icon} /><span>{t(`tab.${key}`)}</span></NavLink>)}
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

/** Install, language, light/dark, palette (+ sign out when signed in). Always in the top bar. */
function Toolbar({ signedIn }: { signedIn: boolean }) {
  const { t, lang, toggleLang, theme, toggleTheme, appMode, install } = useSettings();
  const { open } = useSheet();
  const logout = useLogout();
  const { setResult } = useScanResult();
  return (
    <div className={`toolbar ${signedIn ? "compact" : ""}`}>
      {!appMode && (
        <button className="btn-install" aria-label={t("install")} onClick={async () => {
          if ((await install()) === "manual") open(<><h2>{t("install")}</h2><p>{t("install.manual")}</p></>);
        }}><Icon n="install" /><span>{t("install")}</span></button>
      )}
      <span className="grow" />
      <button className="ibtn" onClick={toggleLang} aria-label="language"><span className="langtxt">{lang === "km" ? "EN" : "ខ្មែរ"}</span></button>
      <button className="ibtn" onClick={toggleTheme} aria-label="theme"><Icon n={theme === "dark" ? "sun" : "moon"} /></button>
      <button className="ibtn" onClick={() => open(<PaletteSheet />)} aria-label="palette"><Icon n="palette" /></button>
      {signedIn && <button className="ibtn" aria-label={t("signout")} onClick={() => { setResult(null); logout.mutate(); }}><Icon n="logout" /></button>}
    </div>
  );
}

export default function Layout() {
  const { bottom, t } = useSettings();
  const { pathname } = useLocation();
  const session = useSession();
  const role = session.data?.role;
  const tabs = role === "citizen";
  return (
    <div id="app" className={bottom ? "layout-bottom" : "layout-top"}>
      <header className="top">
        <Link className="brand" to="/" ><img src="/icons/logo.png" alt="" width="46" height="46" /><span className="brand-name">{t("app.name")}</span></Link>
        <Toolbar signedIn={!!role} />
      </header>
      {!bottom && tabs && <Tabs className="tabs-top" />}
      <main id="view"><div className="page" key={pathname}><Outlet /></div></main>
      {bottom && tabs && <div className="dock"><Tabs /></div>}
      {tabs && <ApprovalPrompt />}
    </div>
  );
}
