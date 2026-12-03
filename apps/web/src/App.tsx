import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from '@/components/AppLayout';
import RequireSession from '@/components/RequireSession';
import AdminPage from '@/pages/AdminPage';
import AttendancePage from '@/pages/AttendancePage';
import GradesPage from '@/pages/GradesPage';
import LoginPage from '@/pages/LoginPage';
import MaterialsPage from '@/pages/MaterialsPage';
import ProfilePage from '@/pages/ProfilePage';
import TimetablePage from '@/pages/TimetablePage';

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<LoginPage />} />
      <Route element={<RequireSession />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Navigate to="emploi-du-temps" replace />} />
          <Route path="emploi-du-temps" element={<TimetablePage />} />
          <Route path="presences" element={<AttendancePage />} />
          <Route path="supports" element={<MaterialsPage />} />
          <Route path="notes" element={<GradesPage />} />
          <Route path="administration" element={<AdminPage />} />
          <Route path="profil" element={<ProfilePage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
