import type { WebSocket } from 'ws';
import type { NotificationType } from '../auth/auth.constants.js';

export type RealtimeNotification = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityId: string | null;
  readAt: Date | null;
  createdAt: Date;
};

const connections = new Map<string, Set<WebSocket>>();

export function registerConnection(userId: string, socket: WebSocket): void {
  const set = connections.get(userId) ?? new Set<WebSocket>();
  set.add(socket);
  connections.set(userId, set);
}

export function unregisterConnection(userId: string, socket: WebSocket): void {
  const set = connections.get(userId);
  if (!set) {
    return;
  }
  set.delete(socket);
  if (set.size === 0) {
    connections.delete(userId);
  }
}

export function publishToUser(
  userId: string,
  payload:
    | { type: 'notification'; notification: RealtimeNotification }
    | { type: 'unread'; unread: number },
): void {
  const set = connections.get(userId);
  if (!set) {
    return;
  }
  const message = JSON.stringify(payload);
  for (const socket of set) {
    if (socket.readyState === socket.OPEN) {
      socket.send(message);
    }
  }
}

export function connectionCount(): number {
  let count = 0;
  for (const set of connections.values()) {
    count += set.size;
  }
  return count;
}
