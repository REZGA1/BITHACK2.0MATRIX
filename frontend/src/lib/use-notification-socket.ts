import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api';
import type { AppNotification } from '@/lib/types';

type NotificationsResponse = {
  notifications: AppNotification[];
  unread: number;
};

type SocketMessage =
  | { type: 'connected' }
  | { type: 'unread'; unread: number }
  | { type: 'notification'; notification: AppNotification };

const MAX_BACKOFF = 15_000;

export function notificationLink(notification: AppNotification): string {
  switch (notification.type) {
    case 'TIMETABLE_PUBLISHED':
    case 'TIMETABLE_CHANGED':
    case 'SESSION_CANCELLED':
    case 'TEACHER_ABSENCE':
    case 'REPLACEMENT_ASSIGNED':
    case 'MAKEUP_SESSION':
    case 'DEBT_OVERLAP_WARNING':
      return '/app/emploi-du-temps';
    case 'EXAM_SCHEDULE_PUBLISHED':
    case 'EXAM_SCHEDULE_CHANGED':
      return '/app/examens';
    case 'JUSTIFICATION_SUBMITTED':
    case 'JUSTIFICATION_ACCEPTED':
    case 'JUSTIFICATION_REJECTED':
      return '/app/justificatifs';
    case 'ABSENCE_THRESHOLD':
    case 'ABSENCE_THRESHOLD_WARNING':
    case 'ABSENCE_THRESHOLD_EXCEEDED':
      return '/app/presences';
    case 'EXCLUSION_DECISION':
      return '/app/justificatifs';
    case 'ROOM_ASSIGNMENT_REQUESTED':
    case 'ROOM_ASSIGNMENT_APPROVED':
    case 'ROOM_ASSIGNMENT_REJECTED':
      return '/app/administration';
    default:
      return '/app/notifications';
  }
}

export function useNotificationSocket() {
  const [unread, setUnread] = useState(0);
  const [live, setLive] = useState(false);
  const [latest, setLatest] = useState<AppNotification | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const retryRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);

  const refreshUnread = useCallback(async () => {
    try {
      const data = await apiRequest<NotificationsResponse>('/api/notifications/me');
      setUnread(data.unread);
    } catch {
      // The authenticated shell already surfaces account errors.
    }
  }, []);

  useEffect(() => {
    stoppedRef.current = false;

    function connect() {
      if (stoppedRef.current) {
        return;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/api/notifications/ws`);
      socketRef.current = socket;

      socket.addEventListener('open', () => {
        retryRef.current = 0;
        setLive(true);
        // After a reconnect, reload the database history so notifications
        // created while offline are not lost.
        window.dispatchEvent(new Event('app:notifications-refresh'));
      });

      socket.addEventListener('message', (event) => {
        try {
          const message = JSON.parse(String(event.data)) as SocketMessage;
          if (message.type === 'unread') {
            setUnread(message.unread);
          } else if (message.type === 'notification') {
            setUnread((value) => value + 1);
            setLatest(message.notification);
            window.dispatchEvent(
              new CustomEvent('app:notification', { detail: message.notification }),
            );
          }
        } catch {
          // Ignore malformed frames.
        }
      });

      socket.addEventListener('close', () => {
        setLive(false);
        socketRef.current = null;
        if (stoppedRef.current) {
          return;
        }
        // Reload missed notifications from the database after a reconnect.
        void refreshUnread();
        const delay = Math.min(MAX_BACKOFF, 1000 * 2 ** retryRef.current);
        retryRef.current += 1;
        timerRef.current = window.setTimeout(connect, delay);
      });

      socket.addEventListener('error', () => {
        socket.close();
      });
    }

    function onUnread(event: Event) {
      const value = (event as CustomEvent<number>).detail;
      if (typeof value === 'number') {
        setUnread(value);
      }
    }
    window.addEventListener('app:unread', onUnread);

    connect();

    // The socket normally delivers the unread count. If it is not open shortly
    // after mount, fall back to REST immediately instead of waiting a full
    // polling interval.
    const initial = window.setTimeout(() => {
      if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
        void refreshUnread();
      }
    }, 1500);

    // Degraded mode: if WebSockets are unavailable (for example on a
    // serverless deployment), poll the REST endpoint instead.
    const poll = window.setInterval(() => {
      if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
        void refreshUnread();
      }
    }, 30_000);

    return () => {
      stoppedRef.current = true;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      window.clearTimeout(initial);
      window.clearInterval(poll);
      window.removeEventListener('app:unread', onUnread);
      socketRef.current?.close();
    };
  }, [refreshUnread]);

  return { unread, live, latest, refreshUnread };
}
