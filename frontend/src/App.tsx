import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { Dashboard } from "@/pages/Dashboard";
import { DataManagement } from "@/pages/DataManagement";
import { Interventions } from "@/pages/Interventions";
import { Login } from "@/pages/Login";
import { Reports } from "@/pages/Reports";
import { RiskAnalysis } from "@/pages/RiskAnalysis";
import { SemesterReplay } from "@/pages/SemesterReplay";
import { Settings } from "@/pages/Settings";
import { StudentProfile } from "@/pages/StudentProfile";
import { Students } from "@/pages/Students";

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Checking your session…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/:id" element={<StudentProfile />} />
        <Route path="/risk" element={<RiskAnalysis />} />
        <Route path="/replay" element={<SemesterReplay />} />
        <Route path="/interventions" element={<Interventions />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/data" element={<DataManagement />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
