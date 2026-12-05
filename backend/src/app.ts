import express, { type Express } from 'express';
import { attendanceRouter } from './modules/attendance/attendance.routes.js';
import { authHandler } from './modules/auth/auth.routes.js';
import { calendarRouter } from './modules/calendar/calendar.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { debtsRouter } from './modules/debts/debts.routes.js';
import { decisionsRouter } from './modules/decisions/decisions.routes.js';
import { departmentsRouter } from './modules/departments/departments.routes.js';
import { examsRouter } from './modules/exams/exams.routes.js';
import { gradesRouter } from './modules/grades/grades.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { justificationsRouter } from './modules/justifications/justifications.routes.js';
import { materialsRouter } from './modules/materials/materials.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { profileRouter } from './modules/profile/profile.routes.js';
import { studentRouter } from './modules/student/student.routes.js';
import { teacherAbsencesRouter } from './modules/teacher-absences/teacher-absences.routes.js';
import { teacherDocumentsRouter } from './modules/teacher-documents/teacher-documents.routes.js';
import { teachingRouter } from './modules/teaching/teaching.routes.js';
import { timetableRouter } from './modules/timetable/timetable.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { errorHandler } from './shared/error-handler.js';

export function createApp(): Express {
  const app = express();

  // Vercel terminates TLS in front of the function, so Express needs to trust
  // the proxy to report the real protocol and host (secure cookies, origins).
  app.set('trust proxy', 1);

  // Mount Better Auth before any body parser: it reads the raw request stream
  // itself.
  app.all('/api/auth/*', authHandler);

  app.use(express.json({ limit: '100kb' }));

  app.use('/api', usersRouter);
  app.use('/api', departmentsRouter);
  app.use('/api', profileRouter);
  app.use('/api', calendarRouter);
  app.use('/api', dashboardRouter);
  app.use('/api', timetableRouter);
  app.use('/api', teachingRouter);
  app.use('/api', teacherAbsencesRouter);
  app.use('/api', teacherDocumentsRouter);
  app.use('/api', attendanceRouter);
  app.use('/api', justificationsRouter);
  app.use('/api', notificationsRouter);
  app.use('/api', materialsRouter);
  app.use('/api', gradesRouter);
  app.use('/api', examsRouter);
  app.use('/api', debtsRouter);
  app.use('/api', decisionsRouter);
  app.use('/api', studentRouter);
  app.use('/health', healthRouter);
  app.use(errorHandler);

  return app;
}

// Vercel's Express runtime imports the compiled `app.js` as the function
// handler and expects a default export. Local development uses `index.ts`,
// which imports this same instance and calls `listen()`.
const app = createApp();
export default app;
