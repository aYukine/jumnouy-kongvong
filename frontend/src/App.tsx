import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { useSession } from "./api";
import Layout from "./components/Layout";
import { Spinner } from "./components/ui";
import Gateway from "./pages/Gateway";
import LoginCitizen from "./pages/LoginCitizen";
import LoginInstitution from "./pages/LoginInstitution";
import CitizenHome from "./pages/citizen/Home";
import Info from "./pages/citizen/Info";
import Log from "./pages/citizen/Log";
import Share from "./pages/citizen/Share";
import InstitutionHome from "./pages/institution/Home";
import Result from "./pages/institution/Result";
import Scan from "./pages/institution/Scan";

type Role = "citizen" | "institution" | undefined;
const useRole = (): [Role, boolean] => { const s = useSession(); return [s.data?.role, s.isLoading]; };

/** Only the matching role gets in; everyone else goes back to the gateway. */
function Guard({ role, children }: { role: Exclude<Role, undefined>; children: ReactNode }) {
  const [r, loading] = useRole();
  if (loading) return <Spinner />;
  return r === role ? <>{children}</> : <Navigate to="/" replace />;
}
/** Sign-in pages are only for signed-out people. */
function Guest({ children }: { children: ReactNode }) {
  const [r, loading] = useRole();
  if (loading) return <Spinner />;
  return r ? <Navigate to="/" replace /> : <>{children}</>;
}

function Home() {
  const [r, loading] = useRole();
  if (loading) return <Spinner />;
  return r === "citizen" ? <CitizenHome /> : r === "institution" ? <InstitutionHome /> : <Gateway />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login/citizen" element={<Guest><LoginCitizen /></Guest>} />
        <Route path="login/institution" element={<Guest><LoginInstitution /></Guest>} />
        <Route path="info" element={<Guard role="citizen"><Info /></Guard>} />
        <Route path="log" element={<Guard role="citizen"><Log /></Guard>} />
        <Route path="share" element={<Guard role="citizen"><Share /></Guard>} />
        <Route path="scan" element={<Guard role="institution"><Scan /></Guard>} />
        <Route path="result" element={<Guard role="institution"><Result /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
