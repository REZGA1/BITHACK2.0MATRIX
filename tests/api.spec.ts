import { expect, request, test, type APIRequestContext } from '@playwright/test';

const API_URL = process.env.API_URL ?? 'http://localhost:3001';

const accounts = {
  doyen: { email: 'Doyen@gmail.com', password: 'Doyen' },
  chef: { email: 'chef.info@demo.test', password: 'Demo1234!' },
  teacher: { email: 'teacher.info@demo.test', password: 'Demo1234!' },
  student: { email: 'student@demo.test', password: 'Demo1234!' },
};

async function signedInRequest(account: {
  email: string;
  password: string;
}): Promise<APIRequestContext> {
  const context = await request.newContext({ baseURL: API_URL });
  const response = await context.post('/api/auth/sign-in/email', {
    data: account,
  });
  expect(response.ok()).toBeTruthy();
  return context;
}

test.describe('Authentification et rôles', () => {
  test('le Doyen se connecte et lit son profil', async () => {
    const api = await signedInRequest(accounts.doyen);
    const me = await api.get('/api/me');
    expect(me.ok()).toBeTruthy();
    const body = await me.json();
    expect(body.data.user.role).toBe('DOYEN');
    await api.dispose();
  });

  test('un étudiant ne peut pas créer une séance ni écrire des notes', async () => {
    const api = await signedInRequest(accounts.student);

    const sessionAttempt = await api.post('/api/sessions', {
      data: {
        courseId: 'demo-course-inf301',
        teacherId: 'demo-teacher-info',
        groupId: 'demo-group-l3a',
        roomId: 'demo-room-b12',
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });
    expect(sessionAttempt.status()).toBe(403);

    const gradeAttempt = await api.post('/api/grades/me', { data: { grade: 20 } });
    expect([404, 405]).toContain(gradeAttempt.status());

    const grades = await api.get('/api/grades');
    expect(grades.status()).toBe(403);

    await api.dispose();
  });
});

test.describe('Emploi du temps', () => {
  test('un conflit enseignant est refusé avec un message explicite', async () => {
    const api = await signedInRequest(accounts.doyen);

    const response = await api.post('/api/sessions', {
      data: {
        courseId: 'demo-course-inf302',
        teacherId: 'demo-teacher-info',
        groupId: 'demo-group-l3b',
        roomId: 'demo-room-b14',
        startsAt: '2026-11-30T07:30:00.000Z',
        endsAt: '2026-11-30T08:30:00.000Z',
      },
    });

    expect(response.status()).toBe(409);
    const body = await response.json();
    expect(body.error.code).toBe('TIMETABLE_CONFLICT');
    expect(body.error.message).toContain('Conflit');
    await api.dispose();
  });

  test('un étudiant ne voit que les séances de son groupe', async () => {
    const api = await signedInRequest(accounts.student);
    const response = await api.get('/api/timetable');
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.data.sessions.length).toBeGreaterThan(0);
    for (const session of body.data.sessions) {
      expect(session.groupId).toBe('demo-group-l3a');
    }
    await api.dispose();
  });
});

test.describe('Présences', () => {
  test('la feuille est accessible à l’enseignant assigné et refusée aux autres', async () => {
    const teacher = await signedInRequest(accounts.teacher);
    const sheet = await teacher.get('/api/sessions/demo-session-01/attendance');
    expect(sheet.ok()).toBeTruthy();
    const body = await sheet.json();
    expect(body.data.students.length).toBeGreaterThan(0);

    const student = await signedInRequest(accounts.student);
    const denied = await student.get('/api/sessions/demo-session-01/attendance');
    expect(denied.status()).toBe(403);

    await teacher.dispose();
    await student.dispose();
  });
});

test.describe('Supports de cours', () => {
  test('un support est accessible au bon groupe et refusé aux autres', async () => {
    const student = await signedInRequest(accounts.student);
    const materials = await student.get('/api/materials');
    expect(materials.ok()).toBeTruthy();
    const body = await materials.json();
    expect(body.data.materials.length).toBeGreaterThan(0);

    const ownMaterial = body.data.materials.find(
      (entry: { groupId: string; versions: { version: number }[] }) =>
        entry.groupId === 'demo-group-l3a' && entry.versions.length > 0,
    );
    expect(ownMaterial).toBeTruthy();

    const download = await student.get(
      `/api/materials/${ownMaterial.id}/versions/${ownMaterial.versions[0].version}/download`,
    );
    expect(download.ok()).toBeTruthy();

    const forbidden = await student.get('/api/materials/demo-material-04/versions/1/download');
    expect(forbidden.status()).toBe(403);

    await student.dispose();
  });
});
