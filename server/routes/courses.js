import { Router } from 'express';
import { getCourses, joinCourse } from '../controllers/courses.js';
import { requireRole } from '../middleware/auth.js';

export const courseRoutes = Router();

courseRoutes.get('/', getCourses);
courseRoutes.post('/join', requireRole('student'), joinCourse);
