import http from 'node:http';
import { fromNodeHeaders } from 'better-auth/node';
import { WebSocketServer, type WebSocket } from 'ws';
import app from './app.js';
import { auth } from './modules/auth/auth.service.js';
import { unreadNotificationCount } from './modules/notifications/notifications.repository.js';
import { registerConnection, unregisterConnection } from './modules/realtime/notification-hub.js';
import { sweepTeacherPresence } from './modules/timetable/timetable.service.js';
import { isEmailConfigured } from './shared/email.js';
import { env } from './shared/env.js';

const server = http.createServer(app);

// Real-time in-app notifications. The connection is authenticated with the
// existing Better Auth session cookie; the client never supplies a user id.
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.pathname !== '/api/notifications/ws') {
    socket.destroy();
    return;
  }

  void (async () => {
    try {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(request.headers),
      });
      if (!session || session.user.status !== 'ACTIVE') {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, session.user.id);
      });
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  })();
});

wss.on('connection', (socket: WebSocket, userId: string) => {
  registerConnection(userId, socket);
  socket.send(JSON.stringify({ type: 'connected' }));
  void unreadNotificationCount(userId)
    .then((unread) => {
      if (socket.readyState === socket.OPEN) {
        socket.send(JSON.stringify({ type: 'unread', unread }));
      }
    })
    .catch(() => undefined);

  socket.on('close', () => unregisterConnection(userId, socket));
  socket.on('error', () => unregisterConnection(userId, socket));
});

// Vercel's Express runtime imports the entrypoint as a function handler. Keep
// the long-lived server, timers and WebSocket upgrades for local/self-hosted
// runs only; the serverless deployment falls back to REST polling for
// notifications and relies on request-time checks for teacher presence.
if (process.env.VERCEL !== '1') {
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (socket.readyState === socket.OPEN) {
        socket.ping();
      }
    }
  }, 30_000);
  heartbeat.unref();

  // Teacher-presence rule: a published session whose attendance never opened
  // 15 minutes after the start is flagged and the Students/Chef are notified.
  const presenceSweep = setInterval(() => {
    void sweepTeacherPresence().catch((error: unknown) => {
      console.warn(
        'Teacher presence sweep failed:',
        error instanceof Error ? error.message : error,
      );
    });
  }, 60_000);
  presenceSweep.unref();

  server.listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
    console.log(`Notifications WebSocket at ws://localhost:${env.PORT}/api/notifications/ws`);
    if (isEmailConfigured()) {
      console.log(`E-mail notifications enabled (from ${env.EMAIL_FROM})`);
      if (/(^|@)(gmail|googlemail)\.com$/i.test(env.EMAIL_FROM ?? '')) {
        console.warn(
          'EMAIL_FROM is a Gmail address. Resend cannot send from it; use onboarding@resend.dev or a verified domain sender.',
        );
      }
    } else {
      console.warn(
        'E-mail notifications disabled: set RESEND_API_KEY and EMAIL_FROM in .env.local (in-app notifications still work).',
      );
    }
  });
}

export default app;
