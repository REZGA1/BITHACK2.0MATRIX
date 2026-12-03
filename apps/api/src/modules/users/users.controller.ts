import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getAuthSession, getCurrentUser } from '../auth/auth.middleware.js';
import {
  approveTeacher,
  createManagedUser,
  deleteManagedUser,
  getCurrentProfile,
  listManagedUsers,
  updateManagedUser,
} from './users.service.js';
import {
  approveTeacherSchema,
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
} from './users.validation.js';

function userId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A user id is required');
  }
  return id;
}

export async function getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = getAuthSession(req);
    const user = await getCurrentProfile(session.user.id);
    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function getUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const filters = parse(listUsersQuerySchema, req.query);
    const users = await listManagedUsers(actor, filters);
    res.status(200).json({ success: true, data: { users } });
  } catch (error) {
    next(error);
  }
}

export async function postUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createUserSchema, req.body);
    const user = await createManagedUser(actor, input);
    res.status(201).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function patchUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(updateUserSchema, req.body);
    const user = await updateManagedUser(actor, userId(req), input);
    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    await deleteManagedUser(actor, userId(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function approveTeacherAccount(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(approveTeacherSchema, req.body);
    const user = await approveTeacher(actor, userId(req), input.departmentId);
    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}
