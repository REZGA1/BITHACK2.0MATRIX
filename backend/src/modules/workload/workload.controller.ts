import type { NextFunction, Request, Response } from 'express';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { toActor } from '../auth/auth.actor.js';
import {
  closeCampaign,
  createAllocation,
  createCampaign,
  createNeed,
  getCampaignDashboard,
  getMyPreferences,
  getWorkloadSettings,
  listAllocations,
  listCampaigns,
  listDepartmentTeachers,
  listNeeds,
  listPreferences,
  saveMyPreferences,
  saveTeacherProfile,
  saveWorkloadSettings,
  validateAllocations,
} from './workload.service.js';

function actorFromRequest(req: Request) {
  return toActor(getCurrentUser(req));
}

function campaignIdFromRequest(req: Request): string {
  return String(req.params.id ?? '');
}

function sendError(next: NextFunction, error: unknown): void {
  next(error);
}

export async function getCampaignsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listCampaigns(actorFromRequest(req));
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function createCampaignHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await createCampaign(actorFromRequest(req), req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function closeCampaignHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await closeCampaign(
      actorFromRequest(req),
      campaignIdFromRequest(req),
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function getNeedsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listNeeds(
      actorFromRequest(req),
      campaignIdFromRequest(req),
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function createNeedHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await createNeed(
      actorFromRequest(req),
      campaignIdFromRequest(req),
      req.body,
    );
    res.status(201).json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function getPreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listPreferences(
      actorFromRequest(req),
      campaignIdFromRequest(req),
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function getMyPreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getMyPreferences(
      actorFromRequest(req),
      campaignIdFromRequest(req),
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function saveMyPreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await saveMyPreferences(
      actorFromRequest(req),
      campaignIdFromRequest(req),
      req.body,
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function getAllocationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listAllocations(
      actorFromRequest(req),
      campaignIdFromRequest(req),
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function createAllocationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await createAllocation(
      actorFromRequest(req),
      campaignIdFromRequest(req),
      req.body,
    );
    res.status(201).json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function getWorkloadSettingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getWorkloadSettings(actorFromRequest(req));
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function saveWorkloadSettingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await saveWorkloadSettings(actorFromRequest(req), req.body);
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function saveTeacherProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await saveTeacherProfile(actorFromRequest(req), req.body);
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function getDepartmentTeachersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listDepartmentTeachers(actorFromRequest(req));
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function getCampaignDashboardHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getCampaignDashboard(
      actorFromRequest(req),
      campaignIdFromRequest(req),
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}

export async function validateAllocationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await validateAllocations(
      actorFromRequest(req),
      campaignIdFromRequest(req),
    );
    res.json({ success: true, data });
  } catch (error) {
    sendError(next, error);
  }
}