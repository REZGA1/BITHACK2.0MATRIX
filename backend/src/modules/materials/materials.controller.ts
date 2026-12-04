import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../shared/http-error.js';
import { parse } from '../../shared/validate.js';
import { toActor } from '../auth/auth.actor.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import {
  createMaterial,
  downloadMaterialVersion,
  getMaterialVersions,
  getMaterials,
  getTeachablePairs,
  uploadMaterialVersion,
} from './materials.service.js';
import {
  createMaterialSchema,
  listMaterialsQuerySchema,
  uploadVersionQuerySchema,
  versionParamSchema,
} from './materials.validation.js';

function materialId(req: Request): string {
  const id = req.params.id;
  if (!id) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A material id is required');
  }
  return id;
}

export async function getMaterialsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const filters = parse(listMaterialsQuerySchema, req.query);
    const materials = await getMaterials(actor, filters);
    res.status(200).json({ success: true, data: { materials } });
  } catch (error) {
    next(error);
  }
}

export async function getTeachableHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const pairs = await getTeachablePairs(actor);
    res.status(200).json({ success: true, data: { pairs } });
  } catch (error) {
    next(error);
  }
}

export async function postMaterial(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const input = parse(createMaterialSchema, req.body);
    const material = await createMaterial(actor, input);
    res.status(201).json({ success: true, data: { material } });
  } catch (error) {
    next(error);
  }
}

export async function getVersionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const versions = await getMaterialVersions(actor, materialId(req));
    res.status(200).json({ success: true, data: { versions } });
  } catch (error) {
    next(error);
  }
}

export async function postVersion(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const query = parse(uploadVersionQuerySchema, req.query);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const contentType = req.headers['content-type'] ?? 'application/octet-stream';
    const version = await uploadMaterialVersion(
      actor,
      materialId(req),
      query.fileName,
      contentType,
      body,
    );
    res.status(201).json({ success: true, data: { version } });
  } catch (error) {
    next(error);
  }
}

export async function downloadVersionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = toActor(getCurrentUser(req));
    const version = parse(versionParamSchema, req.params.version);
    const file = await downloadMaterialVersion(actor, materialId(req), version);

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
