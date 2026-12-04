import { Router } from 'express';
import { requireSession } from '../auth/auth.middleware.js';
import { chooseDebtSessionHandler, listMyDebtsHandler } from './debts.controller.js';

export const debtsRouter = Router();

debtsRouter.get('/debts/me', requireSession, listMyDebtsHandler);
debtsRouter.post('/debts/:id/choice', requireSession, chooseDebtSessionHandler);
