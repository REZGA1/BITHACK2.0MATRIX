import { expect, request, test, type APIRequestContext } from '@playwright/test';

const API_URL = process.env.API_URL ?? 'http://localhost:3001';

const accounts = {
  doyen: { email: 'Doyen@gmail.com', password: 'Doyen' },
  chef: { email: 'chef.info@demo.test', password: 'Amel' },
  teacher: { email: 'teacher.info@demo.test', password: 'Yacine' },
  student: { email: '12345@students.local', password: 'Lina' },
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

  test('l’inscription publique est désactivée', async () => {
    const context = await request.newContext({ baseURL: API_URL });
    const response = await context.post('/api/auth/sign-up/email', {
      data: {
        email: 'nouveau@demo.test',
        password: 'MotDePasse123!',
        name: 'Nouveau Compte',
        firstName: 'Nouveau',
        lastName: 'Compte',
        role: 'STUDENT',
      },
    });
    expect(response.ok()).toBeFalsy();
    await context.dispose();
  });

  test('un étudiant se connecte avec son matricule', async () => {
    const context = await request.newContext({ baseURL: API_URL });
    const response = await context.post('/api/auth/sign-in/email', {
      data: { email: '12345@students.local', password: 'Lina' },
    });
    expect(response.ok()).toBeTruthy();
    const me = await context.get('/api/me');
    const body = await me.json();
    expect(body.data.user.role).toBe('STUDENT');
    expect(body.data.user.registrationNumber).toBe('12345');
    await context.dispose();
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

  test('un étudiant ne voit que les séances publiées de son groupe', async () => {
    const api = await signedInRequest(accounts.student);
    const response = await api.get('/api/timetable?groupId=demo-group-l3b');
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.data.sessions.length).toBeGreaterThan(0);
    for (const session of body.data.sessions) {
      expect(session.groupId).toBe('demo-group-l3a');
      expect(session.isPublished).toBe(true);
    }
    await api.dispose();
  });
});

test.describe('Absences et ressources', () => {
  test('le taux d’absence est calculé par module et globalement', async () => {
    const api = await signedInRequest(accounts.student);
    const response = await api.get('/api/attendance/absence-rate');
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(Array.isArray(body.data.modules)).toBeTruthy();
    expect(body.data.modules.length).toBeGreaterThan(0);
    expect(body.data.overall.rate).toBeGreaterThanOrEqual(0);
    expect(body.data.overall.rate).toBeLessThanOrEqual(100);
    await api.dispose();
  });

  test('un étudiant ne peut pas déposer un justificatif pour un autre étudiant', async () => {
    const api = await signedInRequest(accounts.student);
    const teacher = await signedInRequest(accounts.teacher);
    const sheet = await teacher.get('/api/sessions/demo-session-01/attendance');
    const body = await sheet.json();
    const other = body.data.records.find(
      (entry: { studentId: string }) => entry.studentId !== 'demo-student',
    );
    expect(other).toBeTruthy();

    const response = await api.post(
      `/api/absences/${other.attendanceId}/justification?fileName=test.pdf`,
      {
        headers: { 'Content-Type': 'application/pdf' },
        data: '%PDF-1.4\n',
      },
    );
    expect([403, 404]).toContain(response.status());

    await api.dispose();
    await teacher.dispose();
  });
});

test.describe('Pointage QR', () => {
  test('un QR valide pointe l’étudiant, un autre groupe est refusé', async () => {
    const teacher = await signedInRequest(accounts.teacher);
    const student = await signedInRequest(accounts.student);

    const ownQr = await teacher.post('/api/sessions/demo-session-01/attendance/qr');
    expect(ownQr.ok()).toBeTruthy();
    const ownBody = await ownQr.json();
    const scan = await student.post('/api/attendance/qr/scan', {
      data: { token: ownBody.data.token },
    });
    expect(scan.ok()).toBeTruthy();
    const scanBody = await scan.json();
    expect(scanBody.data.status).toBe('PRESENT');
    expect(scanBody.data.mode).toBe('QR');

    const otherQr = await teacher.post('/api/sessions/demo-session-03/attendance/qr');
    expect(otherQr.ok()).toBeTruthy();
    const otherBody = await otherQr.json();
    const denied = await student.post('/api/attendance/qr/scan', {
      data: { token: otherBody.data.token },
    });
    expect(denied.status()).toBe(403);
    const deniedBody = await denied.json();
    expect(deniedBody.error.code).toBe('WRONG_GROUP');

    await teacher.dispose();
    await student.dispose();
  });

  test('un jeton QR inconnu est refusé', async () => {
    const student = await signedInRequest(accounts.student);
    const response = await student.post('/api/attendance/qr/scan', {
      data: { token: '000000000000000000000000000000000000000000000000' },
    });
    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe('INVALID_QR_CODE');
    await student.dispose();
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

test.describe('Catalogue de planification', () => {
  test('un étudiant ne peut pas lire le catalogue des cours et des salles', async () => {
    const api = await signedInRequest(accounts.student);
    const courses = await api.get('/api/courses');
    const rooms = await api.get('/api/rooms');
    expect(courses.status()).toBe(403);
    expect(rooms.status()).toBe(403);
    await api.dispose();
  });
});

test.describe('Verrouillage et seuils', () => {
  test('une séance publiée ne peut être ni modifiée ni supprimée', async () => {
    const api = await signedInRequest(accounts.doyen);
    const list = await api.get(
      '/api/timetable?from=2026-09-01T00:00:00.000Z&to=2027-03-20T00:00:00.000Z',
    );
    expect(list.ok()).toBeTruthy();
    const body = await list.json();
    const published = body.data.sessions.find(
      (session: { isPublished: boolean }) => session.isPublished,
    );
    expect(published).toBeTruthy();

    const patch = await api.patch(`/api/sessions/${published.id}`, {
      data: { sessionType: 'TUTORIAL' },
    });
    expect(patch.status()).toBe(409);
    expect((await patch.json()).error.code).toBe('SESSION_PUBLISHED');

    const remove = await api.delete(`/api/sessions/${published.id}`);
    expect(remove.status()).toBe(409);
    await api.dispose();
  });

  test('le Doyen peut modifier le seuil d’absence d’un cours', async () => {
    const api = await signedInRequest(accounts.doyen);
    const list = await api.get('/api/courses');
    expect(list.ok()).toBeTruthy();
    const courses = (await list.json()).data.courses as Array<{
      id: string;
      code: string;
      absenceThreshold: number;
    }>;
    const course = courses.find((entry) => entry.code === 'INF301');
    expect(course).toBeTruthy();
    const original = course.absenceThreshold;
    const target = original === 20 ? 21 : 20;

    const patch = await api.patch(`/api/courses/${course.id}`, {
      data: { absenceThreshold: target },
    });
    expect(patch.status()).toBe(200);
    expect((await patch.json()).data.course.absenceThreshold).toBe(target);

    const restore = await api.patch(`/api/courses/${course.id}`, {
      data: { absenceThreshold: original },
    });
    expect(restore.status()).toBe(200);
    await api.dispose();
  });
});
