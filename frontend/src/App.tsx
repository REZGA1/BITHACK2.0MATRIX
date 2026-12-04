import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from '@/components/AppLayout';
import RequireSession from '@/components/RequireSession';
import { useAppContext } from '@/lib/app-context';
import AdminPage from '@/pages/AdminPage';
import AttendancePage from '@/pages/AttendancePage';
import GradesPage from '@/pages/GradesPage';
import JustificationsPage from '@/pages/JustificationsPage';
import LoginPage from '@/pages/LoginPage';
import MaterialsPage from '@/pages/MaterialsPage';
import NotificationsPage from '@/pages/NotificationsPage';
import ProfilePage from '@/pages/ProfilePage';
import StudentDashboardPage from '@/pages/StudentDashboardPage';
import StudentScanPage from '@/pages/StudentScanPage';
import TimetablePage from '@/pages/TimetablePage';

function HomeRedirect() {
  const { me } = useAppContext();
  return <Navigate to={me.role === 'STUDENT' ? 'tableau-de-bord' : 'emploi-du-temps'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<LoginPage />} />
      <Route element={<RequireSession />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<HomeRedirect />} />
          <Route path="tableau-de-bord" element={<StudentDashboardPage />} />
          <Route path="emploi-du-temps" element={<TimetablePage />} />
          <Route path="presences" element={<AttendancePage />} />
          <Route path="pointage" element={<StudentScanPage />} />
          <Route path="supports" element={<MaterialsPage />} />
          <Route path="notes" element={<GradesPage />} />
          <Route path="justificatifs" element={<JustificationsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="administration" element={<AdminPage />} />
          <Route path="profil" element={<ProfilePage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
