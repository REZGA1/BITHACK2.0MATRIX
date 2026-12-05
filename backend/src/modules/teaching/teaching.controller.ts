import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  buildAssignmentProposal,
  closeCampaign,
  createCampaign,
  getCampaignAdmin,
  getCampaignDetail,
  getDepartmentSettingsForActor,
  getEligibleTeachers,
  getMyAssignments,
  getMyTeachingOverview,
  listDepartmentCampaigns,
  sendPreferenceReminders,
  submitPreference,
  updateAssignment,
  updateDepartmentSettings,
  validateAssignment,
  validateCampaignAssignments,
} from './teaching.service.js';
import {
  assignmentSchema,
  createCampaignSchema,
  eligibleTeachersQuerySchema,
  preferenceSchema,
  updateAssignmentSchema,
  updateSettingsSchema,
} from './teaching.validation.js';

function param(req: Request, name: string): string {
  const value = req.params[name];
  if (!value) {
    throw new HttpError(400, 'VALIDATION_ERROR', `A ${name} is required`);
  }
  return value;
}

export async function getMyTeachingOverviewHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: await getMyTeachingOverview(actor) });
  } catch (error) {
    next(error);
  }
}

export async function getMyAssignmentsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: await getMyAssignments(actor) });
  } catch (error) {
    next(error);
  }
}

export async function getEligibleTeachersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(eligibleTeachersQuerySchema, req.query);
    res.status(200).json({ success: true, data: await getEligibleTeachers(actor, query) });
  } catch (error) {
    next(error);
  }
}

export async function getCampaignHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const data = await getCampaignDetail(actor, param(req, 'id'));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function putPreferenceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(preferenceSchema, req.body);
    const data = await submitPreference(actor, param(req, 'id'), input);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function postCampaignHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createCampaignSchema, req.body);
    const id = await createCampaign(actor, input);
    res.status(201).json({ success: true, data: { id } });
  } catch (error) {
    next(error);
  }
}

export async function listCampaignsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: await listDepartmentCampaigns(actor) });
  } catch (error) {
    next(error);
  }
}

export async function closeCampaignHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: await closeCampaign(actor, param(req, 'id')) });
  } catch (error) {
    next(error);
  }
}

export async function postAssignmentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(assignmentSchema, req.body);
    res.status(201).json({ success: true, data: await validateAssignment(actor, input) });
  } catch (error) {
    next(error);
  }
}

export async function patchAssignmentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(updateAssignmentSchema, req.body);
    res
      .status(200)
      .json({ success: true, data: await updateAssignment(actor, param(req, 'id'), input) });
  } catch (error) {
    next(error);
  }
}

export async function patchSettingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(updateSettingsSchema, req.body);
    res.status(200).json({ success: true, data: await updateDepartmentSettings(actor, input) });
  } catch (error) {
    next(error);
  }
}

export async function getCampaignAdminHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: await getCampaignAdmin(actor, param(req, 'id')) });
  } catch (error) {
    next(error);
  }
}

export async function postProposalHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res
      .status(201)
      .json({ success: true, data: await buildAssignmentProposal(actor, param(req, 'id')) });
  } catch (error) {
    next(error);
  }
}

export async function postValidateCampaignHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res
      .status(200)
      .json({ success: true, data: await validateCampaignAssignments(actor, param(req, 'id')) });
  } catch (error) {
    next(error);
  }
}

export async function getSettingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    res.status(200).json({ success: true, data: await getDepartmentSettingsForActor(actor) });
  } catch (error) {
    next(error);
  }
}

export async function postRemindersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Removing reminders is an N1 operation; the service is shared with the
    // scheduled task and only sends to teachers who have not submitted.
    const actor = toActor(getCurrentUser(req));
    if (actor.role !== 'CHEF_DE_DEPARTEMENT') {
      throw new HttpError(403, 'FORBIDDEN', 'Only the Chef de département can send reminders');
    }
    const sent = await sendPreferenceReminders();
    res.status(200).json({ success: true, data: { sent } });
  } catch (error) {
    next(error);
  }
}
