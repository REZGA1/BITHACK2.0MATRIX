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
const AtsExamsPage = lazy(() => import('@/pages/AtsExamsPage'));
const AttendancePage = lazy(() => import('@/pages/AttendancePage'));
const CalendarPage = lazy(() => import('@/pages/CalendarPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const DebtsPage = lazy(() => import('@/pages/DebtsPage'));
const EditionsPage = lazy(() => import('@/pages/EditionsPage'));
const ExamsPage = lazy(() => import('@/pages/ExamsPage'));
const ExamAdminPage = lazy(() => import('@/pages/ExamAdminPage'));
const GradesPage = lazy(() => import('@/pages/GradesPage'));
const JustificationsPage = lazy(() => import('@/pages/JustificationsPage'));
const MaterialsPage = lazy(() => import('@/pages/MaterialsPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const RoomsPage = lazy(() => import('@/pages/RoomsPage'));
const StudentDashboardPage = lazy(() => import('@/pages/StudentDashboardPage'));
const StudentScanPage = lazy(() => import('@/pages/StudentScanPage'));
const TeachingPage = lazy(() => import('@/pages/TeachingPage'));
const TeacherAbsencesPage = lazy(() => import('@/pages/TeacherAbsencesPage'));
const TeacherExamsPage = lazy(() => import('@/pages/TeacherExamsPage'));
const TeachingAdminPage = lazy(() => import('@/pages/TeachingAdminPage'));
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
  if (me.role === 'STUDENT') {
    return <Navigate to="tableau-de-bord" replace />;
  }
  if (me.role === 'CHEF_DE_DEPARTEMENT' || me.role === 'DOYEN') {
    return <Navigate to="pilotage" replace />;
  }
  if (me.role === 'RECTORAT') {
    return <Navigate to="calendrier" replace />;
  }
  return <Navigate to="emploi-du-temps" replace />;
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
            <Route path="pilotage" element={<DashboardPage />} />
            <Route path="calendrier" element={<CalendarPage />} />
            <Route path="enseignement" element={<TeachingPage />} />
            <Route path="voeux" element={<TeachingAdminPage />} />
            <Route path="editions" element={<EditionsPage />} />
            <Route path="mes-absences-enseignant" element={<TeacherAbsencesPage />} />
            <Route path="surveillances" element={<TeacherExamsPage />} />
            <Route path="emploi-du-temps" element={<TimetablePage />} />
            <Route path="planning-emd" element={<AtsExamsPage />} />
            <Route path="salles" element={<RoomsPage />} />
            <Route path="examens" element={<ExamsPage />} />
            <Route path="examens-admin" element={<ExamAdminPage />} />
            <Route path="dettes" element={<DebtsPage />} />
            <Route path="decisions" element={<Navigate to="/app/justificatifs" replace />} />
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
