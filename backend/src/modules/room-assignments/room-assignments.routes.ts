import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import {
  getRoomAssignmentRequestsHandler,
  postRoomAssignmentDecisionHandler,
  postRoomAssignmentRequestHandler,
} from './room-assignments.controller.js';

export const roomAssignmentsRouter = Router();

// C-02: Chef proposes, Doyen decides. Role and department checks are in the service.
roomAssignmentsRouter.get(
  '/room-assignment-requests',
  requireSession,
  getRoomAssignmentRequestsHandler,
);
roomAssignmentsRouter.post(
  '/room-assignment-requests',
  requireSession,
  postRoomAssignmentRequestHandler,
);
roomAssignmentsRouter.post(
  '/room-assignment-requests/:id/decision',
  requireSession,
  postRoomAssignmentDecisionHandler,
);
