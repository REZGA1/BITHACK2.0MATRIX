import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { addDepartment, addGroup, getDepartments } from './departments.service.js';
import { createDepartmentSchema, createGroupSchema } from './departments.validation.js';

function departmentId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A department id is required');
  }
  return id;
}

export async function listDepartments(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const departments = await getDepartments(actor);
    res.status(200).json({ success: true, data: { departments } });
  } catch (error) {
    next(error);
  }
}

export async function postDepartment(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createDepartmentSchema, req.body);
    const department = await addDepartment(actor, input.name);
    res.status(201).json({ success: true, data: { department } });
  } catch (error) {
    next(error);
  }
}

export async function postGroup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createGroupSchema, req.body);
    const group = await addGroup(actor, departmentId(req), input.name);
    res.status(201).json({ success: true, data: { group } });
  } catch (error) {
    next(error);
  }
}
