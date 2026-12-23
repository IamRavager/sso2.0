import { teachesCourse } from '../db/courses.js';
import { createLesson, deleteLesson, findLesson, listLessons, updateLesson } from '../db/lessons.js';
import { httpError } from '../errors.js';

export function readId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw httpError(400, 'Некорректный номер записи.');
  }
  return id;
}

// Находит занятие из адреса запроса и проверяет, что его ведёт этот преподаватель.
export async function ownedLesson(req) {
  const lesson = await findLesson(readId(req.params.id));
  if (!lesson) throw httpError(404, 'Занятие не найдено.');
  if (lesson.teacher_id !== req.user.id) throw httpError(403, 'Это занятие другого преподавателя.');
  return lesson;
}

async function lessonFields(input, teacherId) {
  const { date, start, end } = input;
  const topic = typeof input.topic === 'string' ? input.topic.trim() : '';
  const room = typeof input.room === 'string' ? input.room.trim() : '';
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const parsed = typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) ? new Date(date) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ||
      typeof start !== 'string' || typeof end !== 'string' || !time.test(start) ||
      !time.test(end) || start >= end || !topic || topic.length > 120 || !room || room.length > 40) {
    throw httpError(400, 'Проверьте тему, аудиторию, дату и время начала и окончания.');
  }
  const courseId = readId(input.courseId);
  if (!await teachesCourse(teacherId, courseId)) throw httpError(403, 'Выберите одну из Ваших дисциплин.');
  return { courseId, topic, date, start, end, room };
}

export async function getLessons(req, res) {
  res.json(await listLessons(req.user));
}

export async function addLesson(req, res) {
  const fields = await lessonFields(req.body ?? {}, req.user.id);
  res.status(201).json(await createLesson(fields));
}

export async function editLesson(req, res) {
  const lesson = await ownedLesson(req);
  const { course_id: courseId, topic, date, start, end, room } = lesson;
  const current = { courseId, topic, date, start, end, room };
  const changes = req.body ?? {};
  if (!Object.keys(current).some(key => key in changes)) {
    throw httpError(400, 'Укажите хотя бы одно поле занятия.');
  }
  // Непереданные поля остаются прежними, а проверяется занятие целиком.
  const fields = await lessonFields({ ...current, ...changes }, req.user.id);
  if (fields.courseId !== courseId) {
    throw httpError(400, 'Дисциплину существующего занятия изменить нельзя.');
  }
  if (!await updateLesson(lesson.id, fields)) throw httpError(404, 'Занятие не найдено.');
  res.json({ id: lesson.id });
}

export async function removeLesson(req, res) {
  const { id } = await ownedLesson(req);
  await deleteLesson(id);
  res.status(204).end();
}
