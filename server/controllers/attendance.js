import { randomUUID } from 'node:crypto';
import { addMark, listAttendance, removeMark } from '../db/attendance.js';
import { isEnrolled } from '../db/courses.js';
import { closeLessonQr, findLessonByQr, saveLessonQr } from '../db/lessons.js';
import { httpError } from '../errors.js';
import { ownedLesson, readId } from './lessons.js';

export async function getAttendance(req, res) {
  res.json(await listAttendance(await ownedLesson(req)));
}

export async function setAttendance(req, res) {
  const lesson = await ownedLesson(req);
  const studentId = readId(req.params.studentId);
  if (typeof req.body?.present !== 'boolean') throw httpError(400, 'Укажите значение present.');
  if (!await isEnrolled(studentId, lesson.course_id)) throw httpError(404, 'Студент не записан на этот курс.');
  if (req.body.present) await addMark(lesson.id, studentId, 'manual');
  else await removeMark(lesson.id, studentId);
  res.status(204).end();
}

export async function openQr(req, res) {
  const lesson = await ownedLesson(req);
  if (!lesson.is_today) throw httpError(409, 'QR можно открыть только в день занятия.');
  // Пока код действует, возвращаем его же, чтобы не сбить отметку группе.
  const { qr_code, qr_expires_at, qr_active } = lesson;
  res.json(qr_active ? { qr_code, qr_expires_at } : await saveLessonQr(lesson.id, randomUUID()));
}

export async function closeQr(req, res) {
  const { id } = await ownedLesson(req);
  await closeLessonQr(id);
  res.status(204).end();
}

export async function checkIn(req, res) {
  const lesson = await findLessonByQr(req.params.code);
  if (!lesson) throw httpError(404, 'Этот QR-код больше не действует.');
  if (!lesson.qr_active) throw httpError(409, 'Время отметки истекло. Попроси преподавателя открыть новый QR.');
  // Занятие могли перенести на другой день, пока QR ещё действует.
  if (!lesson.is_today) throw httpError(409, 'Отметиться можно только в день занятия.');
  if (!await isEnrolled(req.user.id, lesson.course_id)) throw httpError(403, 'Ты не записан на это занятие.');
  // Вторую отметку не пропустит первичный ключ (lesson_id, student_id).
  if (!await addMark(lesson.id, req.user.id, 'qr')) throw httpError(409, 'Ты уже отмечен на этом занятии.');
  res.status(201).json({ topic: lesson.topic });
}
