import { Navigate, Route, Routes } from "react-router";
import Layout from "./components/Layout";
import Cases from "./pages/Cases";
import Clinic from "./pages/Clinic";
import Family from "./pages/Family";
import Home from "./pages/Home";
import Log from "./pages/Log";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="family" element={<Family />} />
        <Route path="clinic" element={<Clinic />} />
        <Route path="cases" element={<Cases />} />
        <Route path="log" element={<Log />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
