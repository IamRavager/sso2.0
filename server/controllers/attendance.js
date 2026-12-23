import { randomUUID } from 'node:crypto';
import { addMark, listAttendance, removeMark } from '../db/attendance.js';
import { isEnrolled } from '../db/courses.js';
import { closeLessonQr, lockLessonByQr, openLessonQr } from '../db/lessons.js';
import { transaction } from '../db/pool.js';
import { httpError } from '../errors.js';
import { ownedLesson, readId } from './lessons.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const qr = await openLessonQr(lesson.id, randomUUID());
  if (!qr) throw httpError(404, 'Занятие не найдено.');
  res.json(qr);
}

export async function closeQr(req, res) {
  const { id } = await ownedLesson(req);
  await closeLessonQr(id);
  res.status(204).end();
}

export async function checkIn(req, res) {
  const { code } = req.params;
  if (!uuid.test(code)) throw httpError(404, 'QR-код не найден.');
  const topic = await transaction(async connection => {
    const lesson = await lockLessonByQr(code, connection);
    if (!lesson) throw httpError(404, 'Этот QR-код больше не действует.');
    if (new Date(lesson.qr_expires_at).getTime() <= Date.now()) {
      throw httpError(409, 'Время отметки истекло. Попроси преподавателя открыть новый QR.');
    }
    // Занятие могли перенести на другой день, пока QR ещё действует.
    if (!lesson.is_today) throw httpError(409, 'Отметиться можно только в день занятия.');
    if (!await isEnrolled(req.user.id, lesson.course_id, connection)) {
      throw httpError(403, 'Ты не записан на это занятие.');
    }
    if (!await addMark(lesson.id, req.user.id, 'qr', connection)) {
      throw httpError(409, 'Ты уже отмечен на этом занятии.');
    }
    return lesson.topic;
  });
  res.status(201).json({ topic });
}
