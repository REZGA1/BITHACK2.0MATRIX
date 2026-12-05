import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  decideRoomAssignmentRequest,
  getRoomAssignmentRequests,
  requestRoomAssignment,
} from './room-assignments.service.js';
import {
  createRoomAssignmentRequestSchema,
  decideRoomAssignmentRequestSchema,
  listRoomAssignmentRequestsQuerySchema,
} from './room-assignments.validation.js';

function requestId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A request id is required');
  }
  return id;
}

export async function getRoomAssignmentRequestsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listRoomAssignmentRequestsQuerySchema, req.query);
    res.status(200).json({ success: true, data: await getRoomAssignmentRequests(actor, query) });
  } catch (error) {
    next(error);
  }
}

export async function postRoomAssignmentRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createRoomAssignmentRequestSchema, req.body);
    res.status(201).json({ success: true, data: await requestRoomAssignment(actor, input) });
  } catch (error) {
    next(error);
  }
}

export async function postRoomAssignmentDecisionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(decideRoomAssignmentRequestSchema, req.body);
    res.status(200).json({
      success: true,
      data: await decideRoomAssignmentRequest(actor, requestId(req), input),
    });
  } catch (error) {
    next(error);
  }
}
