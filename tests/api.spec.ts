import { expect, request, test, type APIRequestContext } from '@playwright/test';

const API_URL = process.env.API_URL ?? 'http://localhost:3001';
const DEDICATED_SECURITY_API_READY = Boolean(
  process.env.RECTORAT_SECURITY_TEST_API_URL &&
    process.env.RECTORAT_SECURITY_TEST_DB_CONFIRMED === 'true',
);

const accounts = {
  doyen: { email: 'Doyen@gmail.com', password: 'Doyen' },
  chef: { email: 'chef.info@demo.test', password: 'Amel' },
  chefMath: { email: 'chef.math@demo.test', password: 'Karim' },
  staff: { email: 'staff.info@demo.test', password: 'Sara' },
  teacher: { email: 'teacher.info@demo.test', password: 'Yacine' },
  student: { email: '12345@students.local', password: 'Lina' },
};

async function signedInRequest(
  account: { email: string; password: string },
  baseURL = API_URL,
): Promise<APIRequestContext> {
  const context = await request.newContext({ baseURL });
  const response = await context.post('/api/auth/sign-in/email', {
    data: account,
  });
  expect(response.ok()).toBeTruthy();
  return context;
}

async function withDedicatedSecurityTestAccount(
  account: { email: string; password: string },
  action: (context: APIRequestContext) => Promise<void>,
): Promise<void> {
  const baseURL = process.env.RECTORAT_SECURITY_TEST_API_URL;
  if (!baseURL || process.env.RECTORAT_SECURITY_TEST_DB_CONFIRMED !== 'true') {
    throw new Error('Authorization tests require a dedicated API and disposable test database confirmation.');
  }

  const context = await request.newContext({ baseURL });
  try {
    const signIn = await context.post('/api/auth/sign-in/email', { data: account });
    expect(signIn.ok()).toBeTruthy();
    await action(context);
  } finally {
    await context.dispose();
  }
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

test.describe('Protection du compte Rectorat', () => {
  test('le Doyen ne peut promouvoir aucun compte au rôle Rectorat', async () => {
    test.skip(
      !DEDICATED_SECURITY_API_READY,
      'Requires the dedicated API and explicit confirmation that it uses a disposable test database.',
    );
    await withDedicatedSecurityTestAccount(accounts.doyen, async (doyen) => {
      const usersResponse = await doyen.get('/api/users?role=TEACHER');
      expect(usersResponse.ok()).toBeTruthy();
      const users = (await usersResponse.json()).data.users as Array<{ id: string }>;
      expect(users.length).toBeGreaterThan(0);

      const promotion = await doyen.patch(`/api/users/${users[0]!.id}`, {
        data: { role: 'RECTORAT' },
      });
      expect(promotion.status()).toBe(403);

      const creation = await doyen.post('/api/users', {
        data: {
          firstName: 'Demo',
          lastName: 'Rectorat',
          email: 'must-not-be-created@demo.test',
          password: 'NotARealAccount123!',
          role: 'RECTORAT',
        },
      });
      expect(creation.status()).toBe(400);
    });
  });

  test('Doyen et Chef ne peuvent modifier ni supprimer le compte Rectorat', async () => {
    test.skip(
      !DEDICATED_SECURITY_API_READY ||
        !process.env.DEMO_RECTORAT_EMAIL ||
        !process.env.DEMO_RECTORAT_PASSWORD,
      'Requires the dedicated API, disposable test database confirmation and the provisioned Rectorat fixture.',
    );

    let rectoratId = '';
    await withDedicatedSecurityTestAccount(
      {
        email: process.env.DEMO_RECTORAT_EMAIL!,
        password: process.env.DEMO_RECTORAT_PASSWORD!,
      },
      async (rectorat) => {
        const profileResponse = await rectorat.get('/api/me');
        expect(profileResponse.ok()).toBeTruthy();
        const profile = (await profileResponse.json()).data.user as { id: string; role: string };
        expect(profile.role).toBe('RECTORAT');
        rectoratId = profile.id;
      },
    );

    for (const account of [accounts.doyen, accounts.chef]) {
      await withDedicatedSecurityTestAccount(account, async (admin) => {
        const edit = await admin.patch(`/api/users/${rectoratId}`, {
          data: { firstName: 'Must Not Change' },
        });
        expect(edit.status()).toBe(403);

        const deletion = await admin.delete(`/api/users/${rectoratId}`);
        expect(deletion.status()).toBe(403);
      });
    }
  });

  test('Rectorat consulte le calendrier global sans pouvoir gérer les données', async () => {
    test.skip(
      !process.env.RECTORAT_SECURITY_TEST_API_URL ||
        process.env.RECTORAT_SECURITY_TEST_DB_CONFIRMED !== 'true' ||
        !process.env.DEMO_RECTORAT_EMAIL ||
        !process.env.DEMO_RECTORAT_PASSWORD,
      'Requires the dedicated API, disposable test database confirmation and the provisioned Rectorat fixture.',
    );

    await withDedicatedSecurityTestAccount(
      {
        email: process.env.DEMO_RECTORAT_EMAIL!,
        password: process.env.DEMO_RECTORAT_PASSWORD!,
      },
      async (rectorat) => {
        const timetable = await rectorat.get('/api/timetable');
        expect(timetable.ok()).toBeTruthy();
        const otherDepartmentTimetable = await rectorat.get(
          '/api/timetable?groupId=demo-group-m1',
        );
        expect(otherDepartmentTimetable.ok()).toBeTruthy();
        const universitySessions = (await otherDepartmentTimetable.json()).data.sessions as Array<{
          groupId: string;
        }>;
        expect(universitySessions.length).toBeGreaterThan(0);
        expect(universitySessions.every((session) => session.groupId === 'demo-group-m1')).toBeTruthy();

        const sessionAttempt = await rectorat.post('/api/sessions', {
          data: {
            courseId: 'missing-course',
            teacherId: 'missing-teacher',
            groupId: 'missing-group',
            roomId: 'missing-room',
            startsAt: new Date(Date.now() + 86_400_000).toISOString(),
            endsAt: new Date(Date.now() + 90_000_000).toISOString(),
          },
        });
        expect(sessionAttempt.status()).toBe(403);

        expect((await rectorat.get('/api/users')).status()).toBe(403);
        expect((await rectorat.get('/api/departments')).status()).toBe(403);
        expect((await rectorat.get('/api/grades')).status()).toBe(403);
        expect((await rectorat.post('/api/departments', { data: { name: 'Must Not Exist' } })).status()).toBe(403);
      },
    );
  });
});

test.describe('Portée des rôles opérationnels', () => {
  test('un Chef reste limité à son département pour la consultation et la planification', async () => {
    test.skip(!DEDICATED_SECURITY_API_READY, 'Requires a disposable test database.');
    await withDedicatedSecurityTestAccount(accounts.chef, async (chef) => {
      const otherDepartmentUsers = await chef.get('/api/users?departmentId=demo-dept-math');
      expect(otherDepartmentUsers.ok()).toBeTruthy();
      const users = (await otherDepartmentUsers.json()).data.users as Array<{ departmentId: string | null }>;
      expect(users.length).toBeGreaterThan(0);
      expect(users.every((entry) => entry.departmentId === 'demo-dept-info')).toBeTruthy();

      const otherDepartmentSessions = await chef.get('/api/timetable?groupId=demo-group-m1');
      expect(otherDepartmentSessions.ok()).toBeTruthy();
      const timetable = (await otherDepartmentSessions.json()).data.sessions as Array<{ departmentId: string }>;
      expect(timetable.every((entry) => entry.departmentId === 'demo-dept-info')).toBeTruthy();

      const crossDepartmentSchedule = await chef.post('/api/sessions', {
        data: {
          courseId: 'demo-course-mat201',
          teacherId: 'demo-teacher-math',
          groupId: 'demo-group-m1',
          roomId: 'demo-room-c201',
          startsAt: new Date(Date.now() + 86_400_000).toISOString(),
          endsAt: new Date(Date.now() + 90_000_000).toISOString(),
        },
      });
      expect(crossDepartmentSchedule.status()).toBe(403);
    });
  });

  test('ATS consulte le calendrier de son département sans droits de planification', async () => {
    test.skip(!DEDICATED_SECURITY_API_READY, 'Requires a disposable test database.');
    await withDedicatedSecurityTestAccount(accounts.staff, async (ats) => {
      const timetable = await ats.get('/api/timetable');
      expect(timetable.ok()).toBeTruthy();
      const sessions = (await timetable.json()).data.sessions as Array<{ departmentId: string }>;
      expect(sessions.length).toBeGreaterThan(0);
      expect(sessions.every((session) => session.departmentId === 'demo-dept-info')).toBeTruthy();

      const otherDepartment = await ats.get('/api/timetable?groupId=demo-group-m1');
      expect(otherDepartment.ok()).toBeTruthy();
      const otherSessions = (await otherDepartment.json()).data.sessions as Array<{ departmentId: string }>;
      expect(otherSessions.length).toBe(0);
      const sessionAttempt = await ats.post('/api/sessions', {
        data: {
          courseId: 'missing-course',
          teacherId: 'missing-teacher',
          groupId: 'missing-group',
          roomId: 'missing-room',
          startsAt: new Date(Date.now() + 86_400_000).toISOString(),
          endsAt: new Date(Date.now() + 90_000_000).toISOString(),
        },
      });
      expect(sessionAttempt.status()).toBe(403);
      expect((await ats.get('/api/rooms')).status()).toBe(403);
    });
  });

  test('un enseignant ne peut pas consulter la feuille de présence d’un autre enseignant', async () => {
    test.skip(!DEDICATED_SECURITY_API_READY, 'Requires a disposable test database.');
    await withDedicatedSecurityTestAccount(accounts.teacher, async (teacher) => {
      const denied = await teacher.get('/api/sessions/demo-session-02/attendance');
      expect(denied.status()).toBe(403);
    });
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

test.describe('Campagnes de charge pédagogique', () => {
  test('un enseignant consulte les campagnes de son département sans pouvoir les gérer', async () => {
    const teacher = await signedInRequest(accounts.teacher);
    const campaigns = await teacher.get('/api/workload/campaigns');
    expect(campaigns.ok()).toBeTruthy();
    const payload = await campaigns.json();
    expect(Array.isArray(payload.data)).toBeTruthy();

    const creationAttempt = await teacher.post('/api/workload/campaigns', {
      data: {
        title: 'Unauthorized test campaign',
        semester: 'S1',
        startsAt: new Date().toISOString(),
        closesAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
    });
    expect(creationAttempt.status()).toBe(403);
    await teacher.dispose();

    const student = await signedInRequest(accounts.student);
    const denied = await student.get('/api/workload/campaigns');
    expect(denied.status()).toBe(403);
    await student.dispose();
  });

  test('un Chef ne lit pas les feuilles de présence d’un autre département', async () => {
    const mathChef = await signedInRequest(accounts.chefMath);
    const denied = await mathChef.get('/api/sessions/demo-session-01/attendance');
    expect(denied.status()).toBe(403);
    await mathChef.dispose();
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
