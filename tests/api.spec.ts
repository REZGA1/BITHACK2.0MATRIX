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
  student: { email: '12345@students.local', password: 'Lina' },
  studentDebt: { email: '12346@students.local', password: 'Yasmine' },
  studentL3B: { email: '12351@students.local', password: 'Walid' },
  studentMath: { email: '12354@students.local', password: 'Meriem' },
  studentDecision: { email: '12349@students.local', password: 'Anis' },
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
    const list = await api.get(
      '/api/timetable?from=2026-09-01T00:00:00.000Z&to=2027-06-20T00:00:00.000Z',
    );
    const sessions = (await list.json()).data.sessions as Array<{
      id: string;
      courseId: string;
      teacherId: string;
      groupId: string;
      roomId: string;
      startsAt: string;
      status: string;
    }>;
    const existing = sessions.find((session) => session.status === 'SCHEDULED');
    expect(existing).toBeTruthy();

    const response = await api.post('/api/sessions', {
      data: {
        courseId: existing!.courseId,
        teacherId: existing!.teacherId,
        groupId: existing!.groupId,
        roomId: existing!.roomId,
        startsAt: new Date(new Date(existing!.startsAt).getTime() + 5 * 60_000).toISOString(),
        endsAt: new Date(new Date(existing!.startsAt).getTime() + 30 * 60_000).toISOString(),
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
    expect(Array.isArray(body.data.calendar)).toBeTruthy();
    await api.dispose();
  });

  test('le planning EMD applique la salle de la section de l’étudiant', async () => {
    const api = await signedInRequest(accounts.student);
    const response = await api.get('/api/exams/me');
    expect(response.ok()).toBeTruthy();
    const exams = (await response.json()).data.exams;
    const inf301 = exams.find((exam: { courseCode: string }) => exam.courseCode === 'INF301');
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

  test('les préférences de notification e-mail sont modifiables', async () => {
    const api = await signedInRequest(accounts.student);
    const initial = await api.get('/api/notifications/preferences');
    const initialBody = (await initial.json()).data;
    expect(initialBody.inAppEnabled).toBe(true);

    const update = await api.put('/api/notifications/preferences', {
      data: { emailEnabled: !initialBody.emailEnabled },
    });
    expect(update.ok()).toBeTruthy();
    expect((await update.json()).data.emailEnabled).toBe(!initialBody.emailEnabled);

    await api.put('/api/notifications/preferences', {
      data: { emailEnabled: initialBody.emailEnabled },
    });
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
