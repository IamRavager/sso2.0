import { Router } from 'express';
import { closeQr, getAttendance, openQr, setAttendance } from '../controllers/attendance.js';
import { addLesson, editLesson, getLessons, removeLesson } from '../controllers/lessons.js';
import { requireRole } from '../middleware/auth.js';

export const lessonRoutes = Router();
const teacher = requireRole('teacher');

lessonRoutes.get('/', getLessons);
lessonRoutes.post('/', teacher, addLesson);
lessonRoutes.patch('/:id', teacher, editLesson);
lessonRoutes.delete('/:id', teacher, removeLesson);

lessonRoutes.get('/:id/attendance', teacher, getAttendance);
lessonRoutes.put('/:id/attendance/:studentId', teacher, setAttendance);

lessonRoutes.post('/:id/qr', teacher, openQr);
lessonRoutes.delete('/:id/qr', teacher, closeQr);
