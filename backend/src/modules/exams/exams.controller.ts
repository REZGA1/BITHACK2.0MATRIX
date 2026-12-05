import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  createExam,
  deleteExam,
  getMyExams,
  getMyTeacherExams,
  listDepartmentExams,
  listManagedExams,
  proposeExamResources,
  publishExam,
  updateExam,
} from './exams.service.js';
import {
  examInputSchema,
  examProposalQuerySchema,
  listDepartmentExamsQuerySchema,
  listExamsQuerySchema,
} from './exams.validation.js';

function examId(req: Request): string {
  const value = req.params.id;
  if (!value) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'An exam id is required');
  }
  return value;
}

export async function listMyExamsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listExamsQuerySchema, req.query);
    const exams = await getMyExams(actor, query);
    res.status(200).json({ success: true, data: { exams } });
  } catch (error) {
    next(error);
  }
}

export async function listMyTeacherExamsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listExamsQuerySchema, req.query);
    const exams = await getMyTeacherExams(actor, query);
    res.status(200).json({ success: true, data: { exams } });
  } catch (error) {
    next(error);
  }
}

export async function listDepartmentExamsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listDepartmentExamsQuerySchema, req.query);
    const exams = await listDepartmentExams(actor, query);
    res.status(200).json({ success: true, data: { exams } });
  } catch (error) {
    next(error);
  }
}

export async function listManagedExamsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(listExamsQuerySchema, req.query);
    const exams = await listManagedExams(actor, query);
    res.status(200).json({ success: true, data: { exams } });
  } catch (error) {
    next(error);
  }
}

export async function postExamHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(examInputSchema, req.body);
    res.status(201).json({ success: true, data: { exam: await createExam(actor, input) } });
  } catch (error) {
    next(error);
  }
}

export async function putExamHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(examInputSchema, req.body);
    res
      .status(200)
      .json({ success: true, data: { exam: await updateExam(actor, examId(req), input) } });
  } catch (error) {
    next(error);
  }
}

export async function deleteExamHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    await deleteExam(actor, examId(req));
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    next(error);
  }
}

export async function publishExamHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: { exam: await publishExam(actor, examId(req)) } });
  } catch (error) {
    next(error);
  }
}

export async function proposeExamResourcesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(examProposalQuerySchema, req.query);
    res.status(200).json({ success: true, data: await proposeExamResources(actor, query) });
  } catch (error) {
    next(error);
  }
}
