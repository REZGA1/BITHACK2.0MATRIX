import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { downloadDecisionDocument, getMyDecisions, verifyDecision } from './decisions.service.js';

function decisionId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A decision id is required');
  }
  return id;
}

export async function listMyDecisionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const decisions = await getMyDecisions(actor);
    res.status(200).json({ success: true, data: { decisions } });
  } catch (error) {
    next(error);
  }
}

export async function downloadDecisionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const file = await downloadDecisionDocument(actor, decisionId(req));
    const asciiName = file.fileName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Length', file.body.length);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(file.body);
  } catch (error) {
    next(error);
  }
}

export async function verifyDecisionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const code = req.params.code;
    if (!code) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'A verification code is required');
    }
    const result = await verifyDecision(code);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
