import type { NextFunction, Request, Response } from 'express';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  createDepartmentTeacherAbsence,
  listDepartmentTeacherAbsences,
} from './teacher-absence.service.js';
import { createTeacherAbsenceSchema } from './teacher-absence.validation.js';

export async function getTeacherAbsencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const absences = await listDepartmentTeacherAbsences(toActor(getCurrentUser(req)));
    res.status(200).json({ success: true, data: { absences } });
  } catch (error) {
    next(error);
  }
}

export async function postTeacherAbsenceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const absence = await createDepartmentTeacherAbsence(
      toActor(getCurrentUser(req)),
      parse(createTeacherAbsenceSchema, req.body),
    );
    res.status(201).json({ success: true, data: { absence } });
  } catch (error) {
    next(error);
  }
}
