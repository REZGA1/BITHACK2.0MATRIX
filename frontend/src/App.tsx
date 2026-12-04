import { Loader2 } from 'lucide-react';
import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from '@/components/AppLayout';
import RequireSession from '@/components/RequireSession';
import { useI18n } from '@/i18n/I18nProvider';
import { useAppContext } from '@/lib/app-context';

// Route-level code splitting keeps the first paint small; the login page is
// loaded immediately because it is the public entry point.
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const AdminPage = lazy(() => import('@/pages/AdminPage'));
const AttendancePage = lazy(() => import('@/pages/AttendancePage'));
const DebtsPage = lazy(() => import('@/pages/DebtsPage'));
const DecisionsPage = lazy(() => import('@/pages/DecisionsPage'));
const ExamsPage = lazy(() => import('@/pages/ExamsPage'));
const GradesPage = lazy(() => import('@/pages/GradesPage'));
const JustificationsPage = lazy(() => import('@/pages/JustificationsPage'));
const MaterialsPage = lazy(() => import('@/pages/MaterialsPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const StudentDashboardPage = lazy(() => import('@/pages/StudentDashboardPage'));
const StudentScanPage = lazy(() => import('@/pages/StudentScanPage'));
const TimetablePage = lazy(() => import('@/pages/TimetablePage'));

function PageLoader() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Loader2 className="animate-spin text-muted-foreground" aria-label={t('common.loading')} />
    </div>
  );
}

function HomeRedirect() {
  const { me } = useAppContext();
  return <Navigate to={me.role === 'STUDENT' ? 'tableau-de-bord' : 'emploi-du-temps'} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/connexion" element={<LoginPage />} />
        <Route element={<RequireSession />}>
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<HomeRedirect />} />
            <Route path="tableau-de-bord" element={<StudentDashboardPage />} />
            <Route path="emploi-du-temps" element={<TimetablePage />} />
            <Route path="examens" element={<ExamsPage />} />
            <Route path="dettes" element={<DebtsPage />} />
            <Route path="decisions" element={<DecisionsPage />} />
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
    </Suspense>
  );
}
