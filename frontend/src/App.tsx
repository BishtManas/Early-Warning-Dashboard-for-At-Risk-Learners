import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { StudentShell } from "@/components/layout/StudentShell";
import { homeFor, useAuth } from "@/hooks/useAuth";
import { Dashboard } from "@/pages/Dashboard";
import { DataManagement } from "@/pages/DataManagement";
import { Interventions } from "@/pages/Interventions";
import { Login } from "@/pages/Login";
import { MarkAttendance } from "@/pages/MarkAttendance";
import { Messages } from "@/pages/Messages";
import { LiveRoom } from "@/components/online/LiveRoom";
import { Notes } from "@/pages/Notes";
import { OnlineClasses } from "@/pages/OnlineClasses";
import { Reports } from "@/pages/Reports";
import { RiskAnalysis } from "@/pages/RiskAnalysis";
import { SemesterReplay } from "@/pages/SemesterReplay";
import { Settings } from "@/pages/Settings";
import { StudentProfile } from "@/pages/StudentProfile";
import { Students } from "@/pages/Students";
import { StudentAttendance } from "@/pages/student/StudentAttendance";
import { StudentHome } from "@/pages/student/StudentHome";
import { StudentMessages } from "@/pages/student/StudentMessages";
import { StudentNotes } from "@/pages/student/StudentNotes";

function Gate({ area }: { area: "staff" | "student" }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Checking your session…</div>;
  if (!user) return <Navigate to="/login" replace />;
  const isStudent = user.role === "student";
  if (area === "staff" && isStudent) return <Navigate to={homeFor(user)} replace />;
  if (area === "student" && !isStudent) return <Navigate to={homeFor(user)} replace />;
  return area === "staff" ? <AppShell /> : <StudentShell />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Gate area="staff" />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/attendance" element={<MarkAttendance />} />
        <Route path="/messages" element={<Messages />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/online" element={<OnlineClasses audience="staff" />} />
        <Route path="/online/:id" element={<LiveRoom backTo="/online" />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/:id" element={<StudentProfile />} />
        <Route path="/risk" element={<RiskAnalysis />} />
        <Route path="/replay" element={<SemesterReplay />} />
        <Route path="/interventions" element={<Interventions />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/data" element={<DataManagement />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="/student" element={<Gate area="student" />}>
        <Route index element={<StudentHome />} />
        <Route path="notes" element={<StudentNotes />} />
        <Route path="online" element={<OnlineClasses audience="student" />} />
        <Route path="online/:id" element={<LiveRoom backTo="/student/online" />} />
        <Route path="attendance" element={<StudentAttendance />} />
        <Route path="messages" element={<StudentMessages />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
