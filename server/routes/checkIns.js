import { Router } from 'express';
import { checkIn } from '../controllers/attendance.js';
import { requireRole } from '../middleware/auth.js';

export const checkInRoutes = Router();

checkInRoutes.post('/:code', requireRole('student'), checkIn);
