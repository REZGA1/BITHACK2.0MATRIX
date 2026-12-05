import { once } from 'node:events';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import WebSocket from 'ws';

const API_URL = process.env.API_URL ?? 'http://localhost:3001';
const WS_URL = API_URL.replace(/^http/, 'ws');

const accounts = {
  doyen: { email: 'Doyen@gmail.com', password: 'Doyen' },
  chef: { email: 'chef.info@demo.test', password: 'Amel' },
  teacher: { email: 'teacher.info@demo.test', password: 'Yacine' },
  teacher2: { email: 'teacher2.info@demo.test', password: 'Nadia' },
  teacherMath: { email: 'teacher.math@demo.test', password: 'Omar' },
  teacherCross: { email: 'teacher.cross@demo.test', password: 'Ines' },
  student: { email: '12345@students.local', password: 'Lina' },
  studentDebt: { email: '12346@students.local', password: 'Yasmine' },
  studentL3B: { email: '12351@students.local', password: 'Walid' },
  studentMath: { email: '12354@students.local', password: 'Meriem' },
  studentDecision: { email: '12349@students.local', password: 'Anis' },
  rectorat: { email: 'rectorat@demo.test', password: 'Rectorat' },
  staff: { email: 'staff.info@demo.test', password: 'Sara' },
};

const studentAccounts = [
  accounts.student,
  accounts.studentL3B,
  accounts.studentMath,
  accounts.studentDebt,
];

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

type LiveSession = {
  id: string;
  groupId: string;
  teacherId: string;
  courseCode: string;
  studentApi: APIRequestContext;
  teacherApi: APIRequestContext;
  studentAccount: { email: string; password: string };
};

// The seed inserts a live demo session for whichever group is free at seed
// time. The test discovers it from each Student's own timetable.
async function findLiveSession(): Promise<LiveSession | null> {
  const teacherByEmail: Record<string, { email: string; password: string }> = {
    'demo-teacher-info': accounts.teacher,
    'demo-teacher2-info': accounts.teacher2,
    'demo-teacher-math': accounts.teacherMath,
  };

  for (const studentAccount of studentAccounts) {
    const studentApi = await signedInRequest(studentAccount);
    const response = await studentApi.get(
      `/api/timetable?from=${new Date(Date.now() - 3600_000).toISOString()}&to=${new Date(
        Date.now() + 3 * 3600_000,
      ).toISOString()}`,
    );
    if (!response.ok()) {
      await studentApi.dispose();
      continue;
    }
    const body = await response.json();
    const session = body.data.sessions.find(
      (entry: { id: string }) => entry.id === 'demo-session-live',
    );
    if (!session) {
      await studentApi.dispose();
      continue;
    }
    const teacherAccount = teacherByEmail[session.teacherId];
    if (!teacherAccount) {
      await studentApi.dispose();
      continue;
    }
    const teacherApi = await signedInRequest(teacherAccount);
    return {
      id: session.id,
      groupId: session.groupId,
      teacherId: session.teacherId,
      courseCode: session.courseCode,
      studentApi,
      teacherApi,
      studentAccount,
    };
  }
  return null;
}

function pdfBody(): Buffer {
  return Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');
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
    expect(body.data.user.faculty).toBe('Faculté des Sciences');
    await context.dispose();
  });

  test('les photos de profil sont fixes et propres à chaque rôle', async () => {
    const images = new Set<string>();
    for (const account of [accounts.doyen, accounts.chef, accounts.teacher, accounts.student]) {
      const api = await signedInRequest(account);
      const me = await api.get('/api/me');
      const image = (await me.json()).data.user.image as string | null;
      expect(image).toMatch(/^https:\/\//);
      images.add(image!);

      const attempt = await api.post('/api/profile/avatar', {
        data: { image: 'https://example.com/other.jpg' },
      });
      expect(attempt.status()).toBe(403);
      expect((await attempt.json()).error.code).toBe('AVATAR_READ_ONLY');

      const authAttempt = await api.post('/api/auth/update-user', {
        data: { image: 'https://example.com/other.jpg' },
      });
      expect(authAttempt.ok()).toBeFalsy();

      const unchanged = await api.get('/api/me');
      expect((await unchanged.json()).data.user.image).toBe(image);
      await api.dispose();
    }
    expect(images.size).toBe(4);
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

test.describe('Emploi du temps et examens', () => {
  test('un conflit enseignant est refusé avec un message explicite', async () => {
    const api = await signedInRequest(accounts.doyen);
    // 2027-01-16 is a Saturday outside the seeded sessions, vacations and
    // Ramadan. The base session is created so the test does not depend on
    // whichever seeded session happens to be in the future.
    const date = '2027-01-16';
    const createdIds: string[] = [];
    const base = {
      courseId: 'demo-course-inf301',
      teacherId: 'demo-teacher-info',
      groupId: 'demo-group-l3a',
      startsAt: `${date}T08:00:00+01:00`,
      endsAt: `${date}T09:30:00+01:00`,
      sessionType: 'LECTURE',
      semester: 'S1',
    };

    try {
      // Remove leftovers from a previously interrupted run of this test.
      const day = await api.get(
        `/api/timetable?from=${date}T00:00:00%2B01:00&to=2027-01-17T00:00:00%2B01:00`,
      );
      for (const session of (await day.json()).data.sessions as Array<{
        id: string;
        groupId: string;
      }>) {
        if (session.groupId === 'demo-group-l3a') {
          await api.delete(`/api/sessions/${session.id}`);
        }
      }

      const first = await api.post('/api/sessions', {
        data: { ...base, roomId: 'demo-room-b12' },
      });
      expect(first.status()).toBe(201);
      createdIds.push((await first.json()).data.session.id);

      // Same teacher and time, different room: the teacher conflict must win.
      const response = await api.post('/api/sessions', {
        data: { ...base, roomId: 'demo-room-a101' },
      });
      expect(response.status()).toBe(409);
      const body = await response.json();
      expect(body.error.code).toBe('TIMETABLE_CONFLICT');
      expect(body.error.message).toContain('Conflit');
    } finally {
      for (const id of createdIds) {
        await api.delete(`/api/sessions/${id}`);
      }
      await api.dispose();
    }
  });

  test('un enseignant non affecté à la matière, au type et au groupe est refusé (V-07)', async () => {
    const api = await signedInRequest(accounts.doyen);
    const list = await api.get(
      '/api/timetable?from=2026-09-01T00:00:00.000Z&to=2027-06-20T00:00:00.000Z',
    );
    const sessions = (await list.json()).data.sessions as Array<{
      courseId: string;
      groupId: string;
      roomId: string;
      startsAt: string;
      endsAt: string;
      status: string;
      isPublished: boolean;
    }>;
    const existing = sessions.find(
      (session) =>
        session.status === 'SCHEDULED' &&
        session.isPublished &&
        new Date(session.startsAt) > new Date(),
    );
    expect(existing).toBeTruthy();

    const response = await api.post('/api/sessions', {
      data: {
        courseId: existing!.courseId,
        // The maths teacher holds no assignment for this course/group/type.
        teacherId: 'demo-teacher-math',
        groupId: existing!.groupId,
        roomId: existing!.roomId,
        startsAt: existing!.startsAt,
        endsAt: existing!.endsAt,
        sessionType: 'LECTURE',
      },
    });

    expect(response.status()).toBe(409);
    expect((await response.json()).error.code).toBe('TEACHER_NOT_ASSIGNED');
    await api.dispose();
  });

  test('RG-08 : les avertissements non bloquants sont renvoyés à la création', async () => {
    const api = await signedInRequest(accounts.doyen);
    // 2027-01-12 is a Tuesday outside the seeded vacations and Ramadan period.
    const date = '2027-01-12';
    const slots = [
      { start: '08:00', end: '09:30' },
      { start: '09:40', end: '11:10' },
      { start: '11:20', end: '12:50' },
      { start: '13:00', end: '14:30' },
      { start: '14:40', end: '16:10' },
    ];
    const createdIds: string[] = [];

    try {
      // Remove leftovers from a previously interrupted run of this test.
      const day = await api.get(
        `/api/timetable?from=${date}T00:00:00%2B01:00&to=2027-01-13T00:00:00%2B01:00`,
      );
      for (const session of (await day.json()).data.sessions as Array<{
        id: string;
        groupId: string;
      }>) {
        if (session.groupId === 'demo-group-l3a') {
          await api.delete(`/api/sessions/${session.id}`);
        }
      }

      for (const [index, slot] of slots.entries()) {
        const response = await api.post('/api/sessions', {
          data: {
            courseId: 'demo-course-inf301',
            teacherId: 'demo-teacher-info',
            groupId: 'demo-group-l3a',
            roomId: 'demo-room-b12',
            startsAt: `${date}T${slot.start}:00+01:00`,
            endsAt: `${date}T${slot.end}:00+01:00`,
            sessionType: 'LECTURE',
            semester: 'S1',
          },
        });
        expect(response.status()).toBe(201);
        const data = (await response.json()).data;
        createdIds.push(data.session.id);

        const warnings = (data.warnings as string[]).join(' ');
        if (index < 4) {
          expect(warnings).not.toContain('plus de 4 séances');
        } else {
          expect(warnings).toContain('plus de 4 séances');
        }
      }
    } finally {
      for (const id of createdIds) {
        await api.delete(`/api/sessions/${id}`);
      }
      await api.dispose();
    }
  });

  test('le vendredi, les vacances et les créneaux hors grille sont refusés', async () => {
    const api = await signedInRequest(accounts.doyen);
    const base = {
      courseId: 'demo-course-inf301',
      teacherId: 'demo-teacher-info',
      groupId: 'demo-group-l3a',
      roomId: 'demo-room-b12',
    };

    const friday = await api.post('/api/sessions', {
      data: {
        ...base,
        startsAt: '2026-12-04T08:00:00+01:00',
        endsAt: '2026-12-04T09:30:00+01:00',
      },
    });
    expect(friday.status()).toBe(400);
    expect((await friday.json()).error.code).toBe('NON_TEACHING_DAY');

    const holiday = await api.post('/api/sessions', {
      data: {
        ...base,
        startsAt: '2026-12-15T08:00:00+01:00',
        endsAt: '2026-12-15T09:30:00+01:00',
      },
    });
    expect(holiday.status()).toBe(409);
    expect((await holiday.json()).error.code).toBe('ACADEMIC_CALENDAR_BLOCKED');

    const offGrid = await api.post('/api/sessions', {
      data: {
        ...base,
        startsAt: '2026-12-06T10:00:00+01:00',
        endsAt: '2026-12-06T11:30:00+01:00',
      },
    });
    expect(offGrid.status()).toBe(400);
    expect((await offGrid.json()).error.code).toBe('INVALID_TIME_SLOT');
    await api.dispose();
  });

  test('la grille horaire expose les créneaux et les jours bloqués', async () => {
    const api = await signedInRequest(accounts.doyen);
    const normal = await api.get(
      '/api/timetable/grid?departmentId=demo-dept-info&date=2026-12-06T12:00:00.000Z',
    );
    expect(normal.ok()).toBeTruthy();
    const normalBody = await normal.json();
    expect(normalBody.data.slots).toHaveLength(6);
    expect(normalBody.data.slots[0]).toEqual({ start: '08:00', end: '09:30' });

    const friday = await api.get(
      '/api/timetable/grid?departmentId=demo-dept-info&date=2026-12-04T12:00:00.000Z',
    );
    expect((await friday.json()).data.blocked).toBe('NON_TEACHING_DAY');

    // Saturday is a teaching day now: only Friday is excluded.
    const saturday = await api.get(
      '/api/timetable/grid?departmentId=demo-dept-info&date=2026-12-05T12:00:00.000Z',
    );
    const saturdayBody = await saturday.json();
    expect(saturdayBody.data.blocked).toBeNull();
    expect(saturdayBody.data.slots).toHaveLength(6);

    const holiday = await api.get(
      '/api/timetable/grid?departmentId=demo-dept-info&date=2026-12-15T12:00:00.000Z',
    );
    expect((await holiday.json()).data.blocked).toBe('ACADEMIC_CALENDAR_BLOCKED');
    await api.dispose();
  });

  test('le chef de département fixe librement le début et la fin d’une séance', async () => {
    const api = await signedInRequest(accounts.chef);
    // 2027-01-09 is a Saturday, outside vacations and Ramadan.
    const date = '2027-01-09';
    const createdIds: string[] = [];

    try {
      // Remove leftovers from a previously interrupted run of this test.
      const day = await api.get(
        `/api/timetable?from=${date}T00:00:00%2B01:00&to=2027-01-10T00:00:00%2B01:00`,
      );
      for (const session of (await day.json()).data.sessions as Array<{
        id: string;
        groupId: string;
      }>) {
        if (session.groupId === 'demo-group-l3a') {
          await api.delete(`/api/sessions/${session.id}`);
        }
      }

      const response = await api.post('/api/sessions', {
        data: {
          courseId: 'demo-course-inf301',
          teacherId: 'demo-teacher-info',
          groupId: 'demo-group-l3a',
          roomId: 'demo-room-b12',
          startsAt: `${date}T10:05:00+01:00`,
          endsAt: `${date}T11:35:00+01:00`,
          sessionType: 'LECTURE',
          semester: 'S1',
        },
      });

      expect(response.status()).toBe(201);
      const data = (await response.json()).data;
      createdIds.push(data.session.id);
      // Off-grid times are kept as entered (09:05Z = 10:05 in Algiers).
      expect(new Date(data.session.startsAt).toISOString()).toBe('2027-01-09T09:05:00.000Z');
      expect(new Date(data.session.endsAt).toISOString()).toBe('2027-01-09T10:35:00.000Z');
    } finally {
      for (const id of createdIds) {
        await api.delete(`/api/sessions/${id}`);
      }
      await api.dispose();
    }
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
    expect(Array.isArray(body.data.calendar)).toBeTruthy();
    await api.dispose();
  });

  test('le planning EMD applique la salle de la section de l’étudiant', async () => {
    const api = await signedInRequest(accounts.student);
    const response = await api.get('/api/exams/me');
    expect(response.ok()).toBeTruthy();
    const exams = (await response.json()).data.exams;
    const inf301 = exams.find((exam: { id: string }) => exam.id === 'demo-exam-inf301');
    expect(inf301).toBeTruthy();
    expect(inf301.roomName).toBe('B12');
    expect(inf301.rooms.length).toBe(2);
    await api.dispose();
  });

  test('un étudiant peut exporter son emploi du temps en iCal', async () => {
    const api = await signedInRequest(accounts.student);
    const response = await api.get('/api/timetable/ical');
    expect(response.ok()).toBeTruthy();
    expect(response.headers()['content-type']).toContain('text/calendar');
    const body = await response.text();
    expect(body).toContain('BEGIN:VCALENDAR');
    expect(body).toContain('demo-session-01@r2-pedagogie');
    expect(body).toContain('END:VCALENDAR');
    await api.dispose();
  });
});

test.describe('Absences et justificatifs', () => {
  test('les compteurs comptaient les absences non justifiées et les alertes', async () => {
    const api = await signedInRequest(accounts.student);
    const response = await api.get('/api/attendance/absence-rate');
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    const inf302 = body.data.modules.find(
      (row: { courseCode: string }) => row.courseCode === 'INF302',
    );
    expect(inf302.threshold).toBe(5);
    expect(inf302.countedAbsences).toBeGreaterThan(inf302.threshold);
    expect(body.data.overall.rate).toBeGreaterThanOrEqual(0);
    expect(body.data.overall.rate).toBeLessThanOrEqual(100);

    const attendance = await api.get('/api/attendance/me');
    const attendanceBody = await attendance.json();
    expect(
      attendanceBody.data.alerts.some((alert: { level: string }) => alert.level === 'EXCEEDED'),
    ).toBeTruthy();
    await api.dispose();
  });

  test('le délai de trois jours ouvrables est appliqué', async () => {
    const api = await signedInRequest(accounts.student);
    const attendance = await api.get('/api/attendance/me');
    const body = await attendance.json();
    const expired = body.data.absences.find(
      (row: { justificationDeadline: string; justificationStatus: string | null }) =>
        new Date(row.justificationDeadline).getTime() < Date.now() && !row.justificationStatus,
    );
    expect(expired).toBeTruthy();

    const response = await api.post(
      `/api/absences/${expired.attendanceId}/justification?fileName=test.pdf&reason=Test`,
      {
        headers: { 'Content-Type': 'application/pdf' },
        data: pdfBody(),
      },
    );
    expect(response.status()).toBe(409);
    expect((await response.json()).error.code).toBe('JUSTIFICATION_DEADLINE_PASSED');
    await api.dispose();
  });

  test('justification déposée, notifiée en temps réel, acceptée et recalculée', async () => {
    const student = await signedInRequest(accounts.student);
    const attendance = await student.get('/api/attendance/me');
    const body = await attendance.json();
    const absence = body.data.absences.find(
      (row: {
        justificationStatus: string | null;
        justificationDeadline: string;
        counted: boolean;
      }) =>
        !row.justificationStatus &&
        row.counted &&
        new Date(row.justificationDeadline).getTime() > Date.now(),
    );
    expect(absence).toBeTruthy();

    const before = (await (await student.get('/api/attendance/absence-rate')).json()).data.overall
      .absent as number;

    const state = await student.storageState();
    const cookie = state.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    const socket = new WebSocket(`${WS_URL}/api/notifications/ws`, {
      headers: { Cookie: cookie },
    });
    await once(socket, 'open');
    const messages: Array<{ type: string; notification?: { type: string } }> = [];
    socket.on('message', (data) => {
      messages.push(JSON.parse(String(data)));
    });

    const submit = await student.post(
      `/api/absences/${absence.attendanceId}/justification?fileName=medical.pdf&reason=Certificat médical`,
      {
        headers: { 'Content-Type': 'application/pdf' },
        data: pdfBody(),
      },
    );
    expect(submit.ok()).toBeTruthy();
    await expect
      .poll(() =>
        messages.some(
          (message) =>
            message.type === 'notification' &&
            message.notification?.type === 'JUSTIFICATION_SUBMITTED',
        ),
      )
      .toBe(true);

    const chef = await signedInRequest(accounts.chef);
    const pending = await chef.get('/api/justifications?status=PENDING');
    const justifications = (await pending.json()).data.justifications;
    const target = justifications.find(
      (entry: { studentId: string }) => entry.studentId === 'demo-student',
    );
    expect(target).toBeTruthy();

    const review = await chef.patch(`/api/justifications/${target.id}`, {
      data: { status: 'ACCEPTED' },
    });
    expect(review.ok()).toBeTruthy();
    await expect
      .poll(() =>
        messages.some(
          (message) =>
            message.type === 'notification' &&
            message.notification?.type === 'JUSTIFICATION_ACCEPTED',
        ),
      )
      .toBe(true);
    socket.close();

    const after = (await (await student.get('/api/attendance/absence-rate')).json()).data.overall
      .absent as number;
    expect(after).toBe(before - 1);

    const mine = await student.get('/api/justifications/me');
    const mineBody = await mine.json();
    expect(
      mineBody.data.justifications.some(
        (entry: { status: string; studentReason: string | null }) =>
          entry.status === 'ACCEPTED' && entry.studentReason === 'Certificat médical',
      ),
    ).toBeTruthy();

    await student.dispose();
    await chef.dispose();
  });
});

test.describe('Pointage QR', () => {
  test('un QR valide pointe l’étudiant, un second scan est refusé', async () => {
    const live = await findLiveSession();
    test.skip(!live, 'No live demo session was available for the QR test');
    if (!live) {
      return;
    }

    const qr = await live.teacherApi.post(`/api/sessions/${live.id}/attendance/qr`);
    expect(qr.ok()).toBeTruthy();
    const qrBody = await qr.json();
    const ttl = new Date(qrBody.data.expiresAt).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(25_000);

    const scan = await live.studentApi.post('/api/attendance/qr/scan', {
      data: { token: qrBody.data.token },
    });
    expect(scan.ok()).toBeTruthy();
    const scanBody = await scan.json();
    expect(scanBody.data.status).toBe('PRESENT');
    expect(scanBody.data.mode).toBe('QR');

    const duplicate = await live.studentApi.post('/api/attendance/qr/scan', {
      data: { token: qrBody.data.token },
    });
    expect(duplicate.status()).toBe(409);
    expect((await duplicate.json()).error.code).toBe('ALREADY_RECORDED');

    const outsiderAccount = studentAccounts.find(
      (account) => account.email !== live.studentAccount.email,
    )!;
    const outsider = await signedInRequest(outsiderAccount);
    const outsiderMe = await outsider.get('/api/me');
    const outsiderGroup = (await outsiderMe.json()).data.user.groupId;
    if (outsiderGroup !== live.groupId) {
      const denied = await outsider.post('/api/attendance/qr/scan', {
        data: { token: qrBody.data.token },
      });
      expect(denied.status()).toBe(403);
      expect((await denied.json()).error.code).toBe('NOT_ENROLLED');
    }
    await outsider.dispose();

    const close = await live.teacherApi.post(`/api/sessions/${live.id}/attendance/close`);
    expect(close.ok()).toBeTruthy();

    await live.studentApi.dispose();
    await live.teacherApi.dispose();
  });

  test('un jeton QR inconnu est refusé', async () => {
    const student = await signedInRequest(accounts.student);
    const response = await student.post('/api/attendance/qr/scan', {
      data: { token: '000000000000000000000000000000000000000000000000' },
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).error.code).toBe('INVALID_QR_CODE');
    await student.dispose();
  });
});

test.describe('Dettes académiques', () => {
  test('l’étudiant endetté choisit la séance en conflit', async () => {
    const api = await signedInRequest(accounts.studentDebt);
    const response = await api.get('/api/debts/me');
    expect(response.ok()).toBeTruthy();
    const debts = (await response.json()).data.debts;
    expect(debts.length).toBeGreaterThan(0);
    const debt = debts[0];
    expect(debt.hasConflict).toBe(true);
    const conflict = debt.sessions.find(
      (session: { requiresChoice: boolean }) => session.requiresChoice,
    );
    expect(conflict).toBeTruthy();

    if (!conflict.selected) {
      const choice = await api.post(`/api/debts/${debt.id}/choice`, {
        data: { sessionId: conflict.id },
      });
      expect(choice.ok()).toBeTruthy();
      const updated = (await choice.json()).data.debt;
      expect(
        updated.sessions.find((session: { id: string }) => session.id === conflict.id).selected,
      ).toBe(true);
    } else {
      expect(conflict.selected).toBe(true);
    }
    await api.dispose();
  });
});

test.describe('Décisions officielles', () => {
  test('la décision est privée, téléchargeable et vérifiable', async () => {
    const owner = await signedInRequest(accounts.studentDecision);
    const mine = await owner.get('/api/decisions/me');
    const decisions = (await mine.json()).data.decisions;
    expect(decisions.length).toBe(1);
    expect(decisions[0].status).toBe('CONFIRMED');

    const download = await owner.get(`/api/decisions/${decisions[0].id}/document`);
    expect(download.ok()).toBeTruthy();
    expect(download.headers()['content-type']).toContain('application/pdf');

    const verify = await request.newContext({ baseURL: API_URL });
    const verification = await verify.get('/api/decisions/verify/R2V-EXC-0042-2026');
    expect(verification.ok()).toBeTruthy();
    expect((await verification.json()).data.valid).toBe(true);
    await verify.dispose();

    const other = await signedInRequest(accounts.student);
    const denied = await other.get(`/api/decisions/${decisions[0].id}/document`);
    expect(denied.status()).toBe(403);
    await owner.dispose();
    await other.dispose();
  });
});

test.describe('Présences, supports et préférences', () => {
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

  test('un étudiant ne peut pas lire le catalogue des cours et des salles', async () => {
    const api = await signedInRequest(accounts.student);
    const courses = await api.get('/api/courses');
    const rooms = await api.get('/api/rooms');
    expect(courses.status()).toBe(403);
    expect(rooms.status()).toBe(403);
    await api.dispose();
  });

  test('les préférences de notification e-mail sont modifiables (N-03/N-04)', async () => {
    const api = await signedInRequest(accounts.student);
    // The demo account may already point to a real inbox for the presentation;
    // restore it at the end so running the suite does not erase it.
    const previous = (await (await api.get('/api/notifications/preferences')).json()).data as {
      emailEnabled: boolean;
      email: string | null;
    };

    try {
      // Start from a clean, opt-out state: the address is optional.
      await api.put('/api/notifications/preferences', {
        data: { emailEnabled: false, email: null },
      });

      const initial = await api.get('/api/notifications/preferences');
      const initialBody = (await initial.json()).data;
      expect(initialBody.inAppEnabled).toBe(true);
      expect(initialBody.emailEnabled).toBe(false);
      expect(initialBody.email).toBeNull();

      // A student cannot opt in without declaring a real address: the internal
      // `matricule@students.local` login alias is never used for delivery.
      const missing = await api.put('/api/notifications/preferences', {
        data: { emailEnabled: true },
      });
      expect(missing.status()).toBe(400);
      expect((await missing.json()).error.code).toBe('EMAIL_REQUIRED');

      const invalid = await api.put('/api/notifications/preferences', {
        data: { emailEnabled: false, email: 'pas-une-adresse' },
      });
      expect(invalid.status()).toBe(400);
      expect((await invalid.json()).error.code).toBe('VALIDATION_ERROR');

      const address = 'lina.notifications@example.test';
      const saved = await api.put('/api/notifications/preferences', {
        data: { emailEnabled: false, email: address },
      });
      expect(saved.ok()).toBeTruthy();
      const savedBody = (await saved.json()).data;
      expect(savedBody.email).toBe(address);
      expect(savedBody.emailEnabled).toBe(false);

      const enabled = await api.put('/api/notifications/preferences', {
        data: { emailEnabled: true, email: address },
      });
      expect(enabled.ok()).toBeTruthy();
      expect((await enabled.json()).data.emailEnabled).toBe(true);

      const reread = await api.get('/api/notifications/preferences');
      const rereadBody = (await reread.json()).data;
      expect(rereadBody.email).toBe(address);
      expect(rereadBody.emailEnabled).toBe(true);

      // Another student never sees the first student's address.
      const other = await signedInRequest(accounts.studentMath);
      const otherBody = (await (await other.get('/api/notifications/preferences')).json()).data;
      expect(otherBody.email).not.toBe(address);
      await other.dispose();
    } finally {
      await api.put('/api/notifications/preferences', {
        data: { emailEnabled: previous.emailEnabled, email: previous.email },
      });
      await api.dispose();
    }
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

  test('le Doyen peut modifier le seuil et les règles de comptage d’un cours', async () => {
    const api = await signedInRequest(accounts.doyen);
    const list = await api.get('/api/courses');
    expect(list.ok()).toBeTruthy();
    const courses = (await list.json()).data.courses as Array<{
      id: string;
      code: string;
      absenceThreshold: number;
      countLectures: boolean;
    }>;
    const course = courses.find((entry) => entry.code === 'INF301');
    expect(course).toBeTruthy();
    const original = course.absenceThreshold;
    const target = original === 5 ? 6 : 5;

    const patch = await api.patch(`/api/courses/${course.id}`, {
      data: { absenceThreshold: target, countLectures: true },
    });
    expect(patch.status()).toBe(200);
    const updated = (await patch.json()).data.course;
    expect(updated.absenceThreshold).toBe(target);
    expect(updated.countLectures).toBe(true);

    const restore = await api.patch(`/api/courses/${course.id}`, {
      data: { absenceThreshold: original, countLectures: course.countLectures },
    });
    expect(restore.status()).toBe(200);
    await api.dispose();
  });
});

test.describe('A2 — Enseignant', () => {
  test('l’enseignant ne voit que ses propres données d’enseignement et sa charge', async () => {
    const api = await signedInRequest(accounts.teacher);
    const overviewResponse = await api.get('/api/teaching/overview/me');
    expect(overviewResponse.ok()).toBeTruthy();
    const overview = (await overviewResponse.json()).data;
    expect(overview.profile.teacherStatus).toBe('PERMANENT');
    expect(overview.assignments.length).toBeGreaterThan(0);
    for (const assignment of overview.assignments) {
      expect(assignment.teacherId).toBe('demo-teacher-info');
    }
    expect(overview.workload.departments.length).toBeGreaterThan(0);
    expect(typeof overview.workload.totalHours).toBe('number');

    const assignmentsResponse = await api.get('/api/teaching/assignments/me');
    expect(assignmentsResponse.ok()).toBeTruthy();
    const assignments = (await assignmentsResponse.json()).data.assignments;
    for (const assignment of assignments) {
      expect(assignment.teacherId).toBe('demo-teacher-info');
    }

    const campaigns = await api.get('/api/teaching/campaigns');
    expect(campaigns.status()).toBe(403);
    await api.dispose();
  });

  test('une séance de remplacement compte dans la charge du remplaçant (AE-06)', async () => {
    const api = await signedInRequest(accounts.teacher2);
    const overviewResponse = await api.get('/api/teaching/overview/me');
    expect(overviewResponse.ok()).toBeTruthy();
    const overview = (await overviewResponse.json()).data;

    const timetableResponse = await api.get(
      '/api/timetable?from=2026-09-01T00:00:00.000Z&to=2027-06-20T00:00:00.000Z',
    );
    expect(timetableResponse.ok()).toBeTruthy();
    const sessions = (await timetableResponse.json()).data.sessions as Array<{
      replacementTeacherId: string | null;
      sessionType: string;
      status: string;
    }>;
    const replacements = sessions.filter(
      (session) =>
        session.replacementTeacherId === 'demo-teacher2-info' && session.status === 'SCHEDULED',
    );
    expect(replacements.length).toBeGreaterThan(0);

    const assignments = (
      overview.assignments as Array<{ status: string; sessionType: string }>
    ).filter((assignment) => assignment.status === 'VALIDATED');
    const count = (rows: Array<{ sessionType: string }>, type: string) =>
      rows.filter((row) => row.sessionType === type).length;

    // RG-15 counts the validated assignments plus the dated replacements.
    expect(overview.workload.counts).toEqual({
      lecture: count(assignments, 'LECTURE') + count(replacements, 'LECTURE'),
      tutorial: count(assignments, 'TUTORIAL') + count(replacements, 'TUTORIAL'),
      practical: count(assignments, 'PRACTICAL') + count(replacements, 'PRACTICAL'),
    });

    await api.dispose();
  });

  test('un enseignant multi-départements voit ses affectations et sa charge dans les deux départements', async () => {
    const api = await signedInRequest(accounts.teacherCross);
    const response = await api.get('/api/teaching/overview/me');
    expect(response.ok()).toBeTruthy();
    const overview = (await response.json()).data;
    const departmentNames = overview.workload.departments
      .map((entry: { departmentName: string }) => entry.departmentName)
      .sort();
    expect(departmentNames).toEqual(['Informatique', 'Mathématiques']);
    const assignmentDepartments = [
      ...new Set(
        overview.assignments.map((entry: { departmentName: string }) => entry.departmentName),
      ),
    ].sort();
    expect(assignmentDepartments).toEqual(['Informatique', 'Mathématiques']);
    await api.dispose();
  });

  test('un vacataire ne peut pas soumettre de vœux et trois choix sont exigés', async () => {
    const vacataire = await signedInRequest(accounts.teacherMath);
    const vacataireResponse = await vacataire.put(
      '/api/teaching/campaigns/demo-campaign-math-s1/preference',
      {
        data: {
          choices: [
            {
              rank: 1,
              courseId: 'demo-course-mat201',
              specialization: 'Mathématiques',
              level: 'M1',
              sessionType: 'LECTURE',
              preferredSlots: [],
              unavailableSlots: [],
            },
            {
              rank: 2,
              courseId: 'demo-course-mat201',
              specialization: 'Mathématiques',
              level: 'M1',
              sessionType: 'TUTORIAL',
              preferredSlots: [],
              unavailableSlots: [],
            },
            {
              rank: 3,
              courseId: 'demo-course-mat201',
              specialization: 'Mathématiques',
              level: 'M1',
              sessionType: 'PRACTICAL',
              preferredSlots: [],
              unavailableSlots: [],
            },
          ],
        },
      },
    );
    expect(vacataireResponse.status()).toBe(403);
    expect((await vacataireResponse.json()).error.code).toBe('VACATAIRE_NO_PREFERENCES');
    await vacataire.dispose();

    const permanent = await signedInRequest(accounts.teacher2);
    const tooFew = await permanent.put('/api/teaching/campaigns/demo-campaign-info-s1/preference', {
      data: {
        choices: [
          {
            rank: 1,
            courseId: 'demo-course-inf301',
            specialization: 'Développement Web',
            level: 'Licence 3',
            sessionType: 'LECTURE',
            preferredSlots: [],
            unavailableSlots: [],
          },
        ],
      },
    });
    expect(tooFew.status()).toBe(400);
    expect((await tooFew.json()).error.code).toBe('MINIMUM_THREE_CHOICES');
    await permanent.dispose();
  });

  test('les absences enseignantes sont privées et régularisables uniquement quand présumées', async () => {
    const api = await signedInRequest(accounts.teacher);
    const mine = await api.get('/api/teacher-absences/me');
    expect(mine.ok()).toBeTruthy();
    const absences = (await mine.json()).data.absences;
    const declared = absences.find(
      (entry: { id: string }) => entry.id === 'demo-teacher-absence-declared',
    );
    expect(declared).toBeTruthy();
    expect(declared.teacherId).toBe('demo-teacher-info');

    const other = await api.get('/api/teacher-absences/demo-teacher-absence-presumed');
    expect(other.status()).toBe(403);

    const departmentList = await api.get('/api/teacher-absences');
    expect(departmentList.status()).toBe(403);

    const notRegularizable = await api.post(
      '/api/teacher-absences/demo-teacher-absence-declared/regularize',
      { data: { reason: 'Tentative de régularisation invalide.' } },
    );
    expect(notRegularizable.status()).toBe(409);
    expect((await notRegularizable.json()).error.code).toBe('ABSENCE_NOT_REGULARIZABLE');

    const detail = await api.get('/api/teacher-absences/demo-teacher-absence-declared');
    expect(detail.ok()).toBeTruthy();
    expect((await detail.json()).data.timeline.length).toBeGreaterThan(0);
    await api.dispose();
  });

  test('l’enseignant déclare une absence future et la séance est annulée', async () => {
    const api = await signedInRequest(accounts.teacher);
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    const timetable = await api.get(`/api/timetable?from=${from}&to=${to}`);
    expect(timetable.ok()).toBeTruthy();
    const sessions = (await timetable.json()).data.sessions as Array<{
      id: string;
      startsAt: string;
      status: string;
      teacherId: string;
    }>;
    const existing = await api.get('/api/teacher-absences/me');
    const existingSessionIds = new Set(
      (await existing.json()).data.absences.map((entry: { sessionId: string }) => entry.sessionId),
    );
    const target = sessions.find(
      (session) =>
        session.teacherId === 'demo-teacher-info' &&
        session.status === 'SCHEDULED' &&
        new Date(session.startsAt).getTime() > Date.now() + 3600_000 &&
        !existingSessionIds.has(session.id),
    );
    expect(target).toBeTruthy();

    const declaration = await api.post('/api/teacher-absences', {
      data: {
        sessionIds: [target!.id],
        reason: 'Empêchement professionnel prévu.',
      },
    });
    expect(declaration.ok()).toBeTruthy();
    const created = (await declaration.json()).data;
    expect(created.count).toBe(1);

    const history = await api.get('/api/teacher-absences/me');
    const absence = (await history.json()).data.absences.find(
      (entry: { id: string }) => entry.id === created.absenceIds[0],
    );
    expect(absence.status).toBe('DECLARED');

    const after = await api.get(
      `/api/timetable?from=${new Date(new Date(target!.startsAt).getTime() - 3600_000).toISOString()}&to=${new Date(new Date(target!.startsAt).getTime() + 3600_000).toISOString()}`,
    );
    const cancelled = (await after.json()).data.sessions.find(
      (session: { id: string }) => session.id === target!.id,
    );
    expect(cancelled.status).toBe('CANCELLED');
    await api.dispose();
  });

  test('les documents, PDF d’appel et iCal sont limités aux données propres', async () => {
    const api = await signedInRequest(accounts.teacher);
    for (const path of [
      '/api/teacher-documents/timetable.pdf',
      '/api/teacher-documents/workload.pdf',
    ]) {
      const response = await api.get(path);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('application/pdf');
    }

    const ical = await api.get('/api/timetable/ical');
    expect(ical.ok()).toBeTruthy();
    expect(await ical.text()).toContain('BEGIN:VCALENDAR');

    const ownSheet = await api.get('/api/sessions/demo-session-01/attendance/pdf');
    expect(ownSheet.status()).toBe(200);
    expect(ownSheet.headers()['content-type']).toContain('application/pdf');

    const otherSheet = await api.get('/api/sessions/demo-session-absence-presumed/attendance/pdf');
    expect(otherSheet.status()).toBe(403);

    const student = await signedInRequest(accounts.student);
    const forbiddenDocument = await student.get('/api/teacher-documents/timetable.pdf');
    expect(forbiddenDocument.status()).toBe(403);
    await student.dispose();
    await api.dispose();
  });

  test('l’enseignant voit ses surveillances EMD et son calendrier en lecture seule', async () => {
    const api = await signedInRequest(accounts.teacherCross);
    const exams = await api.get('/api/exams/teacher/me');
    expect(exams.ok()).toBeTruthy();
    const examList = (await exams.json()).data.exams as Array<{
      courseCode: string;
      invigilationRooms: unknown[];
      students: unknown[];
    }>;
    const mathsExam = examList.find((entry) => entry.courseCode === 'MAT201');
    expect(mathsExam).toBeTruthy();
    expect(mathsExam!.invigilationRooms.length).toBeGreaterThan(0);
    expect(mathsExam!.students.length).toBeGreaterThan(0);

    const calendar = await api.get('/api/calendar/me');
    expect(calendar.ok()).toBeTruthy();
    const entries = (await calendar.json()).data.calendar as Array<{ type: string }>;
    expect(entries.some((entry) => entry.type === 'SEMESTER')).toBe(true);
    expect(entries.some((entry) => entry.type === 'HOLIDAY')).toBe(true);

    const timetable = await api.get(
      `/api/timetable?from=${new Date().toISOString()}&to=${new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()}`,
    );
    expect(timetable.ok()).toBeTruthy();
    expect((await timetable.json()).data.calendar.length).toBeGreaterThan(0);

    const createSession = await api.post('/api/sessions', {
      data: {
        courseId: 'demo-course-mat201',
        teacherId: 'demo-teacher-cross',
        groupId: 'demo-group-m1',
        roomId: 'demo-room-c201',
        startsAt: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
        endsAt: new Date(Date.now() + 3 * 24 * 3600 * 1000 + 2 * 3600 * 1000).toISOString(),
        sessionType: 'LECTURE',
      },
    });
    expect(createSession.status()).toBe(403);

    const justifications = await api.get('/api/justifications');
    expect(justifications.status()).toBe(403);
    await api.dispose();
  });

  test('V-07 : seuls les enseignants affectés sont proposés pour une séance', async () => {
    const chef = await signedInRequest(accounts.chef);
    const query = 'courseId=demo-course-inf301&groupId=demo-group-l3a&sessionType=LECTURE';
    const response = await chef.get(`/api/teaching/eligible-teachers?${query}`);
    expect(response.ok()).toBeTruthy();
    const teachers = (await response.json()).data.teachers as Array<{
      id: string;
      preferenceRank: number | null;
      preferredSlots: string[];
    }>;
    const ids = teachers.map((entry) => entry.id);
    expect(ids).toContain('demo-teacher-info');
    expect(ids).not.toContain('demo-teacher-math');
    expect(teachers.find((entry) => entry.id === 'demo-teacher-info')?.preferenceRank).toBe(1);

    const teacher = await signedInRequest(accounts.teacher);
    const forbidden = await teacher.get(`/api/teaching/eligible-teachers?${query}`);
    expect(forbidden.status()).toBe(403);
    await teacher.dispose();
    await chef.dispose();
  });

  test('V-01 : les permanents sont notifiés à l’ouverture réelle de la campagne', async () => {
    const chef = await signedInRequest(accounts.chef);
    const now = Date.now();

    const future = await chef.post('/api/teaching/campaigns', {
      data: {
        semester: 'S1',
        label: 'Campagne future de test',
        opensAt: new Date(now + 2 * 24 * 3600 * 1000).toISOString(),
        closesAt: new Date(now + 5 * 24 * 3600 * 1000).toISOString(),
      },
    });
    expect(future.status()).toBe(201);
    const futureId = (await future.json()).data.id as string;

    const opened = await chef.post('/api/teaching/campaigns', {
      data: {
        semester: 'S1',
        label: 'Campagne ouverte de test',
        opensAt: new Date(now - 3600_000).toISOString(),
        closesAt: new Date(now + 2 * 24 * 3600 * 1000).toISOString(),
      },
    });
    expect(opened.status()).toBe(201);
    const openedId = (await opened.json()).data.id as string;

    const teacher = await signedInRequest(accounts.teacher);
    const notifications = await teacher.get('/api/notifications/me');
    expect(notifications.ok()).toBeTruthy();
    const list = (await notifications.json()).data.notifications as Array<{
      type: string;
      relatedEntityId: string | null;
    }>;
    expect(
      list.some(
        (entry) =>
          entry.type === 'PREFERENCE_CAMPAIGN_OPENED' && entry.relatedEntityId === openedId,
      ),
    ).toBe(true);
    expect(
      list.some(
        (entry) =>
          entry.type === 'PREFERENCE_CAMPAIGN_OPENED' && entry.relatedEntityId === futureId,
      ),
    ).toBe(false);

    await teacher.dispose();
    await chef.dispose();
  });

  test('V-03 : la relance part deux jours avant la clôture et n’est envoyée qu’une fois', async () => {
    const chef = await signedInRequest(accounts.chef);
    const now = Date.now();
    const campaign = await chef.post('/api/teaching/campaigns', {
      data: {
        semester: 'S1',
        label: 'Campagne de relance de test',
        opensAt: new Date(now - 3600_000).toISOString(),
        closesAt: new Date(now + 24 * 3600 * 1000).toISOString(),
      },
    });
    expect(campaign.status()).toBe(201);
    const campaignId = (await campaign.json()).data.id as string;

    const sweeper = await request.newContext({ baseURL: API_URL });
    const first = await sweeper.post('/api/internal/sweeps');
    expect(first.ok()).toBeTruthy();
    const second = await sweeper.post('/api/internal/sweeps');
    expect(second.ok()).toBeTruthy();
    await sweeper.dispose();

    const teacher = await signedInRequest(accounts.teacher);
    const notifications = await teacher.get('/api/notifications/me');
    const list = (await notifications.json()).data.notifications as Array<{
      type: string;
      relatedEntityId: string | null;
    }>;
    const reminders = list.filter(
      (entry) => entry.type === 'PREFERENCE_REMINDER' && entry.relatedEntityId === campaignId,
    );
    expect(reminders.length).toBe(1);

    await teacher.dispose();
    await chef.dispose();
  });

  test('M0 : le chef suit les vœux, propose puis valide les affectations', async () => {
    const chef = await signedInRequest(accounts.chef);
    const teacher = await signedInRequest(accounts.teacher);
    const now = Date.now();

    const campaign = await chef.post('/api/teaching/campaigns', {
      data: {
        semester: 'S1',
        label: 'Campagne propositions de test',
        opensAt: new Date(now - 3600_000).toISOString(),
        closesAt: new Date(now + 2 * 24 * 3600 * 1000).toISOString(),
        needs: [
          {
            courseId: 'demo-course-inf301',
            groupId: 'demo-group-l3a',
            sessionType: 'TUTORIAL',
            expectedCount: 1,
          },
        ],
      },
    });
    expect(campaign.status()).toBe(201);
    const campaignId = (await campaign.json()).data.id as string;

    const preference = await teacher.put(`/api/teaching/campaigns/${campaignId}/preference`, {
      data: {
        choices: [
          {
            rank: 1,
            courseId: 'demo-course-inf301',
            specialization: 'Développement Web',
            level: 'Licence 3',
            sessionType: 'TUTORIAL',
            preferredSlots: ['Samedi 08:00-09:30'],
            unavailableSlots: [],
          },
          {
            rank: 2,
            courseId: 'demo-course-inf302',
            specialization: 'Bases de données',
            level: 'Licence 3',
            sessionType: 'TUTORIAL',
            preferredSlots: [],
            unavailableSlots: [],
          },
          {
            rank: 3,
            courseId: 'demo-course-inf303',
            specialization: 'Algorithmique',
            level: 'Licence 3',
            sessionType: 'PRACTICAL',
            preferredSlots: [],
            unavailableSlots: [],
          },
        ],
      },
    });
    expect(preference.status()).toBe(200);

    const admin = await chef.get(`/api/teaching/campaigns/${campaignId}/admin`);
    expect(admin.status()).toBe(200);
    const adminBody = (await admin.json()).data;
    expect(adminBody.stats.submitted).toBe(1);
    expect(adminBody.stats.proposed).toBe(0);
    expect(adminBody.preferences.length).toBe(1);
    expect(
      adminBody.teachers.some(
        (entry: { id: string; workload: { totalHours: number | null } }) =>
          entry.id === 'demo-teacher-info' && entry.workload.totalHours !== undefined,
      ),
    ).toBe(true);

    const proposal = await chef.post(`/api/teaching/campaigns/${campaignId}/proposal`);
    expect(proposal.status()).toBe(201);
    expect((await proposal.json()).data.createdCount).toBeGreaterThanOrEqual(1);

    const afterProposal = (
      await (await chef.get(`/api/teaching/campaigns/${campaignId}/admin`)).json()
    ).data;
    expect(afterProposal.stats.proposed).toBeGreaterThanOrEqual(1);

    const validation = await chef.post(`/api/teaching/campaigns/${campaignId}/validate`);
    expect(validation.status()).toBe(200);
    expect((await validation.json()).data.validated).toBeGreaterThanOrEqual(1);

    const afterValidation = (
      await (await chef.get(`/api/teaching/campaigns/${campaignId}/admin`)).json()
    ).data;
    expect(afterValidation.stats.proposed).toBe(0);
    expect(afterValidation.stats.validated).toBeGreaterThanOrEqual(1);
    expect(
      afterValidation.assignments.some(
        (entry: { teacherId: string; status: string; courseId: string }) =>
          entry.teacherId === 'demo-teacher-info' &&
          entry.status === 'VALIDATED' &&
          entry.courseId === 'demo-course-inf301',
      ),
    ).toBe(true);

    await teacher.dispose();
    await chef.dispose();
  });

  test('M0 : les paramètres du département sont lisibles et modifiables par le chef', async () => {
    const chef = await signedInRequest(accounts.chef);
    const current = await chef.get('/api/teaching/settings');
    expect(current.ok()).toBeTruthy();
    const settings = (await current.json()).data;
    expect(settings.departmentId).toBe('demo-dept-info');
    expect(settings.tdWeight).not.toBeUndefined();

    const updated = await chef.patch('/api/teaching/settings', {
      data: {
        tdWeight: settings.tdWeight,
        tpWeight: settings.tpWeight,
        teacherAbsenceGraceMinutes: settings.teacherAbsenceGraceMinutes,
        preferenceReminderDays: settings.preferenceReminderDays,
      },
    });
    expect(updated.status()).toBe(200);
    expect((await updated.json()).data.departmentId).toBe('demo-dept-info');
    await chef.dispose();

    const teacher = await signedInRequest(accounts.teacher);
    expect((await teacher.get('/api/teaching/settings')).status()).toBe(403);
    await teacher.dispose();
  });

  test('E-04/E-05 : propositions de résolution et rapport de conflits', async () => {
    const chef = await signedInRequest(accounts.chef);
    const report = await chef.get('/api/timetable/conflicts');
    expect(report.ok()).toBeTruthy();
    const reportBody = (await report.json()).data;
    expect(reportBody.sessions).toBeGreaterThan(0);
    expect(Array.isArray(reportBody.conflicts)).toBe(true);
    expect(reportBody.blockingCount).toBe(reportBody.conflicts.length);

    const startsAt = new Date('2027-03-06T07:00:00.000Z');
    const proposal = await chef.post('/api/sessions/proposals', {
      data: {
        courseId: 'demo-course-inf301',
        teacherId: 'demo-teacher-info',
        groupId: 'demo-group-l3a',
        roomId: 'demo-room-a101',
        startsAt: startsAt.toISOString(),
        endsAt: new Date(startsAt.getTime() + 90 * 60 * 1000).toISOString(),
        sessionType: 'LECTURE',
        semester: 'S1',
      },
    });
    expect(proposal.status()).toBe(200);
    expect((await proposal.json()).data.proposals.length).toBeGreaterThan(0);
    await chef.dispose();

    const teacher = await signedInRequest(accounts.teacher);
    expect((await teacher.get('/api/timetable/conflicts')).status()).toBe(403);
    expect(
      (await teacher.post('/api/sessions/proposals', { data: {} })).status(),
    ).toBeGreaterThanOrEqual(400);
    await teacher.dispose();
  });

  test('RG-07/RG-21 : la capacité compte les étudiants endettés et les salles libres sont listées', async () => {
    const chef = await signedInRequest(accounts.chef);
    const startsAt = '2027-04-03T07:00:00.000Z';
    const endsAt = '2027-04-03T08:30:00.000Z';

    const withDebt = await chef.get(
      `/api/rooms/available?courseId=demo-course-inf302&groupId=demo-group-l3b&sessionType=PRACTICAL&startsAt=${encodeURIComponent(startsAt)}&endsAt=${encodeURIComponent(endsAt)}`,
    );
    expect(withDebt.ok()).toBeTruthy();
    const debtBody = (await withDebt.json()).data as {
      headcount: number;
      homeCount: number;
      debtCount: number;
      rooms: Array<{ name: string; capacity: number | null }>;
    };
    expect(debtBody.homeCount).toBe(30);
    expect(debtBody.debtCount).toBe(2);
    expect(debtBody.headcount).toBe(32);
    expect(debtBody.rooms.every((room) => (room.capacity ?? 0) >= 32)).toBe(true);
    // B14 has 30 seats: enough for the 30 home students, not for the 2 debts.
    expect(debtBody.rooms.some((room) => room.name === 'B14')).toBe(false);

    const withoutDebt = await chef.get(
      `/api/rooms/available?courseId=demo-course-inf302&groupId=demo-group-l3a&sessionType=PRACTICAL&startsAt=${encodeURIComponent(startsAt)}&endsAt=${encodeURIComponent(endsAt)}`,
    );
    const noDebtBody = (await withoutDebt.json()).data as {
      headcount: number;
      debtCount: number;
      rooms: Array<{ name: string }>;
    };
    expect(noDebtBody.debtCount).toBe(0);
    expect(noDebtBody.headcount).toBe(30);
    expect(noDebtBody.rooms.some((room) => room.name === 'B14')).toBe(true);

    const tooSmall = await chef.post('/api/sessions', {
      data: {
        courseId: 'demo-course-inf301',
        teacherId: 'demo-teacher-info',
        groupId: 'demo-group-l3a',
        roomId: 'demo-room-c301',
        startsAt,
        endsAt,
        sessionType: 'LECTURE',
        semester: 'S1',
      },
    });
    expect(tooSmall.status()).toBe(409);
    expect((await tooSmall.json()).error.code).toBe('ROOM_CAPACITY');

    const fits = await chef.post('/api/sessions', {
      data: {
        courseId: 'demo-course-inf301',
        teacherId: 'demo-teacher-info',
        groupId: 'demo-group-l3a',
        roomId: 'demo-room-a101',
        startsAt,
        endsAt,
        sessionType: 'LECTURE',
        semester: 'S1',
      },
    });
    expect(fits.status()).toBe(201);
    const createdId = (await fits.json()).data.session.id as string;
    expect((await chef.delete(`/api/sessions/${createdId}`)).status()).toBe(204);
    await chef.dispose();

    const teacher = await signedInRequest(accounts.teacher);
    const forbidden = await teacher.get(
      `/api/rooms/available?courseId=demo-course-inf302&groupId=demo-group-l3b&sessionType=TUTORIAL&startsAt=${encodeURIComponent(startsAt)}&endsAt=${encodeURIComponent(endsAt)}`,
    );
    expect(forbidden.status()).toBe(403);
    await teacher.dispose();
  });

  test('M5 : le chef édite l’EDT et la charge d’un enseignant et le plan d’occupation', async () => {
    const chef = await signedInRequest(accounts.chef);

    const teachers = await chef.get('/api/editions/teachers');
    expect(teachers.ok()).toBeTruthy();
    const teacherList = (await teachers.json()).data.teachers as Array<{ id: string }>;
    expect(teacherList.some((entry) => entry.id === 'demo-teacher-info')).toBe(true);
    expect(teacherList.some((entry) => entry.id === 'demo-teacher-math')).toBe(false);

    for (const kind of ['teacher-timetable', 'teacher-workload']) {
      const pdf = await chef.get(`/api/editions/${kind}.pdf?teacherId=demo-teacher-info`);
      expect(pdf.status()).toBe(200);
      expect(pdf.headers()['content-type']).toContain('application/pdf');
      expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
    }

    const foreignTeacher = await chef.get(
      '/api/editions/teacher-timetable.pdf?teacherId=demo-teacher-math',
    );
    expect(foreignTeacher.status()).toBe(403);

    const weekStart = '2026-11-28';
    const occupancy = await chef.get(`/api/rooms/demo-room-b12/occupancy?weekStart=${weekStart}`);
    expect(occupancy.ok()).toBeTruthy();
    const occupancyBody = (await occupancy.json()).data;
    expect(occupancyBody.totalSlots).toBeGreaterThan(0);
    expect(occupancyBody.occupancyRate).toBeGreaterThanOrEqual(0);

    expect(
      (await chef.get(`/api/rooms/demo-room-c201/occupancy?weekStart=${weekStart}`)).status(),
    ).toBe(403);
    await chef.dispose();

    const teacher = await signedInRequest(accounts.teacher);
    expect((await teacher.get('/api/editions/teachers')).status()).toBe(403);
    expect(
      (
        await teacher.get('/api/editions/teacher-workload.pdf?teacherId=demo-teacher-info')
      ).status(),
    ).toBe(403);
    await teacher.dispose();

    const rectorat = await signedInRequest(accounts.rectorat);
    expect((await rectorat.get('/api/departments')).status()).toBe(200);
    expect((await rectorat.get('/api/editions/teachers')).ok()).toBeTruthy();
    expect(
      (
        await rectorat.get('/api/editions/teacher-timetable.pdf?teacherId=demo-teacher-info')
      ).status(),
    ).toBe(200);
    await rectorat.dispose();
  });

  test('E-09 : EMD, conflits, propositions, publication et notifications', async () => {
    const chef = await signedInRequest(accounts.chef);
    const clock = new Date();
    // Each run uses a far-future slot and, if a previous run already used it,
    // shifts by one day. Published EMDs are intentionally kept by the seed, so
    // a fixed slot would otherwise create a false conflict.
    let startsAt = new Date(Date.now() + 200 * 24 * 3600 * 1000);
    startsAt.setUTCHours(clock.getUTCHours(), clock.getUTCMinutes(), 0, 0);

    const buildPayload = (start: Date) => ({
      courseId: 'demo-course-inf301',
      groupId: 'demo-group-l3a',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 2 * 3600 * 1000).toISOString(),
      semester: 'S1',
      notes: 'TEST_SUITE',
      roomIds: ['demo-room-a101'],
      invigilatorIds: ['demo-teacher2-info'],
    });

    let created = await chef.post('/api/exams', { data: buildPayload(startsAt) });
    for (let attempt = 0; attempt < 14 && created.status() === 409; attempt += 1) {
      startsAt = new Date(startsAt.getTime() + 24 * 3600 * 1000);
      created = await chef.post('/api/exams', { data: buildPayload(startsAt) });
    }
    expect(created.status()).toBe(201);
    const payload = buildPayload(startsAt);
    const exam = (await created.json()).data.exam as {
      id: string;
      isPublished: boolean;
      rooms: Array<{ roomName: string }>;
      invigilators: Array<{ teacherId: string }>;
    };
    expect(exam.isPublished).toBe(false);
    expect(exam.rooms[0]?.roomName).toBe('A101');
    expect(exam.invigilators[0]?.teacherId).toBe('demo-teacher2-info');

    const duplicateSection = await chef.post('/api/exams', {
      data: {
        ...payload,
        courseId: 'demo-course-inf302',
        groupId: 'demo-group-l3a2',
        invigilatorIds: [],
      },
    });
    expect(duplicateSection.status()).toBe(409);
    expect((await duplicateSection.json()).error.code).toBe('EXAM_SECTION_CONFLICT');

    const duplicateRoom = await chef.post('/api/exams', {
      data: {
        ...payload,
        courseId: 'demo-course-inf302',
        groupId: 'demo-group-l3b',
        invigilatorIds: [],
      },
    });
    expect(duplicateRoom.status()).toBe(409);
    expect((await duplicateRoom.json()).error.code).toBe('EXAM_ROOM_CONFLICT');

    const freeStart = new Date(startsAt.getTime() + 24 * 3600 * 1000);
    const freeEnd = new Date(freeStart.getTime() + 2 * 3600 * 1000);
    const proposals = await chef.get(
      `/api/exams/proposals?courseId=demo-course-inf301&groupId=demo-group-l3a&startsAt=${encodeURIComponent(
        freeStart.toISOString(),
      )}&endsAt=${encodeURIComponent(freeEnd.toISOString())}`,
    );
    expect(proposals.ok()).toBeTruthy();
    const proposal = (await proposals.json()).data as {
      rooms: unknown[];
      teachers: unknown[];
    };
    expect(proposal.rooms.length).toBeGreaterThan(0);
    expect(proposal.teachers.length).toBeGreaterThan(0);

    const teacherApi = await signedInRequest(accounts.teacher);
    const forbidden = await teacherApi.post('/api/exams', { data: payload });
    expect(forbidden.status()).toBe(403);
    await teacherApi.dispose();

    const published = await chef.post(`/api/exams/${exam.id}/publish`);
    expect(published.ok()).toBeTruthy();
    expect((await published.json()).data.exam.isPublished).toBe(true);

    const student = await signedInRequest(accounts.student);
    const studentExams = await student.get('/api/exams/me');
    expect(studentExams.ok()).toBeTruthy();
    const studentList = (await studentExams.json()).data.exams as Array<{ id: string }>;
    expect(studentList.some((entry) => entry.id === exam.id)).toBe(true);

    const invigilator = await signedInRequest(accounts.teacher2);
    const invigilatorExams = await invigilator.get('/api/exams/teacher/me');
    expect(invigilatorExams.ok()).toBeTruthy();
    const invigilatorList = (await invigilatorExams.json()).data.exams as Array<{
      id: string;
    }>;
    expect(invigilatorList.some((entry) => entry.id === exam.id)).toBe(true);

    const notifications = await student.get('/api/notifications/me');
    const notificationList = (await notifications.json()).data.notifications as Array<{
      type: string;
      relatedEntityId: string | null;
    }>;
    expect(
      notificationList.some(
        (entry) => entry.type === 'EXAM_SCHEDULE_PUBLISHED' && entry.relatedEntityId === exam.id,
      ),
    ).toBe(true);

    await notifications.dispose();
    await student.dispose();
    await invigilator.dispose();
    await chef.dispose();
  });

  test('AE-02 : une séance sans appel est détectée et l’enseignant est notifié', async () => {
    const chef = await signedInRequest(accounts.chef);
    const clock = new Date();
    let startsAt = new Date();
    startsAt.setUTCDate(startsAt.getUTCDate() - (30 + (clock.getUTCDate() % 20)));
    startsAt.setUTCHours(clock.getUTCHours(), clock.getUTCMinutes(), 0, 0);
    if (startsAt.getDay() === 5) {
      startsAt.setUTCDate(startsAt.getUTCDate() - 1);
    }

    const buildPayload = () => ({
      courseId: 'demo-course-inf301',
      teacherId: 'demo-teacher-info',
      groupId: 'demo-group-l3a',
      roomId: 'demo-room-a101',
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + 3600_000).toISOString(),
      sessionType: 'LECTURE',
      subgroup: 'TEST_SUITE',
    });

    let created = await chef.post('/api/sessions', { data: buildPayload() });
    for (let attempt = 0; attempt < 10 && created.status() === 409; attempt += 1) {
      startsAt = new Date(startsAt.getTime() - 24 * 3600 * 1000);
      if (startsAt.getDay() === 5) {
        startsAt = new Date(startsAt.getTime() - 24 * 3600 * 1000);
      }
      created = await chef.post('/api/sessions', { data: buildPayload() });
    }
    expect(created.status()).toBe(201);
    const sessionId = (await created.json()).data.session.id as string;

    const published = await chef.post(`/api/sessions/${sessionId}/publish`);
    expect(published.ok()).toBeTruthy();

    const sweeper = await request.newContext({ baseURL: API_URL });
    const sweep = await sweeper.post('/api/internal/sweeps');
    expect(sweep.ok()).toBeTruthy();
    await sweeper.dispose();

    const absences = await chef.get('/api/teacher-absences');
    expect(absences.ok()).toBeTruthy();
    const absenceList = (await absences.json()).data.absences as Array<{
      sessionId: string;
      origin: string;
      status: string;
    }>;
    const absence = absenceList.find((entry) => entry.sessionId === sessionId);
    expect(absence?.origin).toBe('DETECTED');
    expect(absence?.status).toBe('PRESUMED');

    const teacher = await signedInRequest(accounts.teacher);
    const notifications = await teacher.get('/api/notifications/me');
    const notificationList = (await notifications.json()).data.notifications as Array<{
      type: string;
      relatedEntityId: string | null;
    }>;
    expect(
      notificationList.some(
        (entry) =>
          entry.type === 'TEACHER_ABSENCE_TO_REGULARIZE' && entry.relatedEntityId === sessionId,
      ),
    ).toBe(true);

    await teacher.dispose();
    await chef.dispose();
  });
});

test.describe('N3 — Rectorat et pilotage', () => {
  test('le rectorat gère le calendrier universitaire', async () => {
    const api = await signedInRequest(accounts.rectorat);
    const list = await api.get('/api/calendar/entries');
    expect(list.ok()).toBeTruthy();
    const before = (await list.json()).data.entries as Array<{ id: string }>;

    const create = await api.post('/api/calendar/entries', {
      data: {
        name: 'Journée de test N3',
        type: 'HOLIDAY',
        startsAt: '2027-01-15T00:00:00.000Z',
        endsAt: '2027-01-15T23:59:59.000Z',
      },
    });
    expect(create.status()).toBe(201);
    const created = (await create.json()).data.entry as { id: string; name: string };
    expect(created.name).toBe('Journée de test N3');

    const update = await api.put(`/api/calendar/entries/${created.id}`, {
      data: {
        name: 'Journée de test N3 modifiée',
        type: 'VACATION',
        startsAt: '2027-01-15T00:00:00.000Z',
        endsAt: '2027-01-16T23:59:59.000Z',
      },
    });
    expect(update.ok()).toBeTruthy();
    expect((await update.json()).data.entry.name).toBe('Journée de test N3 modifiée');

    const remove = await api.delete(`/api/calendar/entries/${created.id}`);
    expect(remove.status()).toBe(204);

    const after = await api.get('/api/calendar/entries');
    const entries = (await after.json()).data.entries as Array<{ id: string }>;
    expect(entries.length).toBe(before.length);
    await api.dispose();
  });

  test('les autres rôles ne peuvent pas écrire le calendrier', async () => {
    const payload = {
      name: 'Interdit',
      type: 'HOLIDAY',
      startsAt: '2027-01-15T00:00:00.000Z',
      endsAt: '2027-01-15T23:59:59.000Z',
    };
    for (const account of [accounts.doyen, accounts.chef, accounts.student]) {
      const api = await signedInRequest(account);
      const response = await api.post('/api/calendar/entries', { data: payload });
      expect(response.status()).toBe(403);
      await api.dispose();
    }
  });

  test('le tableau de bord est limité au département du chef', async () => {
    const chef = await signedInRequest(accounts.chef);
    const chefDashboard = await chef.get('/api/dashboard');
    expect(chefDashboard.ok()).toBeTruthy();
    const chefBody = (await chefDashboard.json()).data;
    expect(chefBody.scope).toBe('DEPARTMENT');
    expect(
      chefBody.counters.every(
        (row: { departmentId: string }) => row.departmentId === 'demo-dept-info',
      ),
    ).toBeTruthy();
    expect(chefBody.teacherAbsences.totals.confirmed).toBeGreaterThanOrEqual(0);
    expect(
      chefBody.charges.campaigns.every(
        (row: { departmentId: string }) => row.departmentId === 'demo-dept-info',
      ),
    ).toBeTruthy();
    expect(
      chefBody.rooms.rows.every(
        (row: { departmentName: string | null; departmentId: string }) =>
          row.departmentId === 'demo-dept-info',
      ),
    ).toBeTruthy();
    await chef.dispose();

    const doyen = await signedInRequest(accounts.doyen);
    const doyenDashboard = await doyen.get('/api/dashboard');
    const doyenBody = (await doyenDashboard.json()).data;
    expect(doyenBody.scope).toBe('UNIVERSITY');
    expect(doyenBody.charges.campaigns.length).toBeGreaterThanOrEqual(2);
    expect(doyenBody.rooms.rows.length).toBeGreaterThanOrEqual(chefBody.rooms.rows.length);
    await doyen.dispose();

    const student = await signedInRequest(accounts.student);
    expect((await student.get('/api/dashboard')).status()).toBe(403);
    await student.dispose();
  });

  test('les justificatifs ne sont plus visibles par le doyen', async () => {
    const doyen = await signedInRequest(accounts.doyen);
    expect((await doyen.get('/api/justifications')).status()).toBe(403);
    await doyen.dispose();

    const chef = await signedInRequest(accounts.chef);
    expect((await chef.get('/api/justifications')).ok()).toBeTruthy();
    await chef.dispose();
  });

  test('la grille Ramadan et les séances datées sont exposées', async () => {
    const doyen = await signedInRequest(accounts.doyen);
    const grid = await doyen.get(
      '/api/timetable/grid?departmentId=demo-dept-info&date=2027-02-23T12:00:00.000Z',
    );
    expect(grid.ok()).toBeTruthy();
    const gridBody = (await grid.json()).data;
    expect(
      gridBody.ramadanSlots.some(
        (slot: { start: string; end: string }) => slot.start === '09:00' && slot.end === '10:30',
      ),
    ).toBeTruthy();
    await doyen.dispose();

    const student = await signedInRequest(accounts.student);
    const timetable = await student.get(
      '/api/timetable?from=2027-02-22T00:00:00.000Z&to=2027-02-25T00:00:00.000Z',
    );
    expect(timetable.ok()).toBeTruthy();
    const sessions = (await timetable.json()).data.sessions as Array<{ id: string }>;
    expect(sessions.some((session) => session.id === 'demo-session-ramadan-01')).toBeTruthy();
    await student.dispose();
  });
});

test.describe('A3 — Personnel ATS', () => {
  function currentTeachingWeekStart(): Date {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - ((date.getDay() + 1) % 7));
    return date;
  }

  test('le personnel ATS lit le calendrier mais ne peut pas le modifier', async () => {
    const staff = await signedInRequest(accounts.staff);
    const calendar = await staff.get('/api/calendar/entries');
    expect(calendar.status()).toBe(200);
    const entries = (await calendar.json()).data.entries as Array<{ id: string }>;
    expect(entries.length).toBeGreaterThan(0);

    const write = await staff.post('/api/calendar/entries', {
      data: {
        name: 'Test A3',
        type: 'HOLIDAY',
        startsAt: '2027-03-01T00:00:00.000Z',
        endsAt: '2027-03-02T00:00:00.000Z',
      },
    });
    expect(write.status()).toBe(403);
    await staff.dispose();
  });

  test('l’EDT du personnel ATS reste dans son département et se filtre par spécialité', async () => {
    const staff = await signedInRequest(accounts.staff);
    const from = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    const to = new Date(Date.now() + 120 * 24 * 3600 * 1000).toISOString();

    const response = await staff.get(`/api/timetable?from=${from}&to=${to}`);
    expect(response.status()).toBe(200);
    const sessions = (await response.json()).data.sessions as Array<{
      departmentId: string;
      groupSpecialization: string | null;
    }>;
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((entry) => entry.departmentId === 'demo-dept-info')).toBe(true);

    const filtered = await staff.get(
      `/api/timetable?from=${from}&to=${to}&specialization=Informatique`,
    );
    expect(filtered.status()).toBe(200);
    const filteredSessions = (await filtered.json()).data.sessions as Array<{
      groupSpecialization: string | null;
    }>;
    expect(filteredSessions.length).toBeGreaterThan(0);
    expect(filteredSessions.every((entry) => entry.groupSpecialization === 'Informatique')).toBe(
      true,
    );

    const filters = await staff.get('/api/timetable/filters');
    expect(filters.status()).toBe(200);
    const data = (await filters.json()).data as {
      groups: Array<{ departmentId: string; specialization: string | null }>;
      teachers: Array<{ id: string; name: string }>;
      rooms: Array<{ departmentId: string | null }>;
    };
    expect(data.groups.length).toBeGreaterThan(0);
    expect(data.groups.every((entry) => entry.departmentId === 'demo-dept-info')).toBe(true);
    expect(data.teachers.length).toBeGreaterThan(0);
    expect(
      data.rooms.every(
        (entry) => entry.departmentId === null || entry.departmentId === 'demo-dept-info',
      ),
    ).toBe(true);

    const teacher = await signedInRequest(accounts.teacher);
    expect((await teacher.get('/api/timetable/filters')).status()).toBe(403);
    await teacher.dispose();
    await staff.dispose();
  });

  test('le plan d’occupation calcule le taux et protège les salles des autres départements', async () => {
    const staff = await signedInRequest(accounts.staff);
    const weekStart = currentTeachingWeekStart().toISOString();

    const response = await staff.get(
      `/api/rooms/demo-room-b12/occupancy?weekStart=${encodeURIComponent(weekStart)}`,
    );
    expect(response.status()).toBe(200);
    const occupancy = (await response.json()).data as {
      totalSlots: number;
      occupiedSlots: number;
      freeSlots: number;
      occupancyRate: number;
      days: Array<{ slots: Array<{ entries: unknown[] }> }>;
    };
    expect(occupancy.days.length).toBe(6);
    expect(occupancy.totalSlots).toBeGreaterThan(0);
    expect(occupancy.freeSlots).toBe(occupancy.totalSlots - occupancy.occupiedSlots);
    expect(occupancy.occupancyRate).toBe(
      Math.round((occupancy.occupiedSlots / occupancy.totalSlots) * 100),
    );
    expect(occupancy.days.flatMap((day) => day.slots).length).toBe(occupancy.totalSlots);

    const otherDepartment = await staff.get(
      `/api/rooms/demo-room-c201/occupancy?weekStart=${encodeURIComponent(weekStart)}`,
    );
    expect(otherDepartment.status()).toBe(403);

    const teacher = await signedInRequest(accounts.teacher);
    expect(
      (
        await teacher.get(
          `/api/rooms/demo-room-b12/occupancy?weekStart=${encodeURIComponent(weekStart)}`,
        )
      ).status(),
    ).toBe(403);
    await teacher.dispose();
    await staff.dispose();
  });

  test('le doyen attribue une salle, avec motif et traçabilité, et le personnel la voit', async () => {
    const doyen = await signedInRequest(accounts.doyen);
    const staff = await signedInRequest(accounts.staff);

    const missingReason = await doyen.patch('/api/rooms/demo-room-am1/assignment', {
      data: { departmentId: 'demo-dept-info' },
    });
    expect(missingReason.status()).toBe(400);

    const assigned = await doyen.patch('/api/rooms/demo-room-am1/assignment', {
      data: { departmentId: 'demo-dept-info', reason: 'Attribution de démonstration A3' },
    });
    expect(assigned.status()).toBe(200);
    expect((await assigned.json()).data.room.departmentId).toBe('demo-dept-info');

    const rooms = await staff.get('/api/rooms');
    const list = (await rooms.json()).data.rooms as Array<{
      id: string;
      departmentName: string | null;
      attributedByName: string | null;
      type: string;
      status: string;
    }>;
    const amphi = list.find((entry) => entry.id === 'demo-room-am1');
    expect(amphi?.departmentName).toBe('Informatique');
    expect(amphi?.attributedByName).toBeTruthy();
    expect(amphi?.type).toBe('AMPHI');
    expect(amphi?.status).toBe('AVAILABLE');

    const staffAttempt = await staff.patch('/api/rooms/demo-room-am1/assignment', {
      data: { departmentId: 'demo-dept-info', reason: 'Interdit' },
    });
    expect(staffAttempt.status()).toBe(403);

    const chef = await signedInRequest(accounts.chef);
    expect(
      (
        await chef.patch('/api/rooms/demo-room-am1/assignment', {
          data: { departmentId: 'demo-dept-math', reason: 'Interdit' },
        })
      ).status(),
    ).toBe(403);
    await chef.dispose();

    // Restore the seed state for the demo.
    const restored = await doyen.patch('/api/rooms/demo-room-am1/assignment', {
      data: { departmentId: null, reason: 'Restauration après test A3' },
    });
    expect(restored.status()).toBe(200);
    await doyen.dispose();
    await staff.dispose();
  });

  test('les éditions et le planning EMD sont publiés et limités au département', async () => {
    const staff = await signedInRequest(accounts.staff);

    const exams = await staff.get('/api/exams/department');
    expect(exams.status()).toBe(200);
    const examList = (await exams.json()).data.exams as Array<{
      departmentId: string;
      isPublished: boolean;
      groupSpecialization: string | null;
      rooms: unknown[];
      invigilators: unknown[];
    }>;
    expect(examList.length).toBeGreaterThan(0);
    expect(
      examList.every((entry) => entry.departmentId === 'demo-dept-info' && entry.isPublished),
    ).toBe(true);
    expect(examList.every((entry) => Array.isArray(entry.rooms))).toBe(true);
    expect(examList.every((entry) => Array.isArray(entry.invigilators))).toBe(true);

    const filteredExams = await staff.get('/api/exams/department?specialization=Informatique');
    const filteredList = (await filteredExams.json()).data.exams as Array<{
      groupSpecialization: string | null;
    }>;
    expect(filteredList.every((entry) => entry.groupSpecialization === 'Informatique')).toBe(true);

    const timetablePdf = await staff.get('/api/editions/timetable.pdf?specialization=Informatique');
    expect(timetablePdf.status()).toBe(200);
    expect(timetablePdf.headers()['content-type']).toContain('application/pdf');
    expect((await timetablePdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

    const emdPdf = await staff.get('/api/editions/emd.pdf?specialization=Informatique');
    expect(emdPdf.status()).toBe(200);
    expect(emdPdf.headers()['content-type']).toContain('application/pdf');
    expect((await emdPdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

    expect((await staff.get('/api/editions/timetable.pdf')).status()).toBe(400);

    const teacher = await signedInRequest(accounts.teacher);
    expect(
      (await teacher.get('/api/editions/timetable.pdf?specialization=Informatique')).status(),
    ).toBe(403);
    expect((await teacher.get('/api/exams/department')).status()).toBe(403);
    await teacher.dispose();

    const student = await signedInRequest(accounts.student);
    expect((await student.get('/api/editions/emd.pdf?specialization=Informatique')).status()).toBe(
      403,
    );
    await student.dispose();
    await staff.dispose();
  });

  test('le personnel ATS peut choisir son canal e-mail (N-03/N-04)', async () => {
    const staff = await signedInRequest(accounts.staff);
    const previousResponse = await staff.get('/api/notifications/preferences');
    expect(previousResponse.status()).toBe(200);
    const previous = (await previousResponse.json()).data as {
      emailEnabled: boolean;
      email: string | null;
    };

    try {
      const save = await staff.put('/api/notifications/preferences', {
        data: { emailEnabled: false, email: null },
      });
      expect(save.status()).toBe(200);
      const saved = (await save.json()).data as {
        emailEnabled: boolean;
        email: string | null;
      };
      expect(saved.emailEnabled).toBe(false);
      // Staff fall back to their account address when no contact is declared.
      expect(saved.email).toBe('staff.info@demo.test');
    } finally {
      await staff.put('/api/notifications/preferences', {
        data: { emailEnabled: previous.emailEnabled, email: previous.email },
      });
      await staff.dispose();
    }
  });
});

test.describe('N3 — protection du compte Rectorat', () => {
  test('le Doyen ne voit ni ne modifie le compte Rectorat', async () => {
    const doyen = await signedInRequest(accounts.doyen);
    const users = await doyen.get('/api/users');
    const list = (await users.json()).data.users as Array<{ id: string; role: string }>;
    expect(list.some((entry) => entry.role === 'RECTORAT')).toBe(false);

    const patch = await doyen.patch('/api/users/demo-rectorat', {
      data: { firstName: 'Test' },
    });
    expect(patch.status()).toBe(403);

    const remove = await doyen.delete('/api/users/demo-rectorat');
    expect(remove.status()).toBe(403);
    await doyen.dispose();
  });
});
