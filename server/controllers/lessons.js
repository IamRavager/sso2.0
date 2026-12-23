import { teachesCourse } from '../db/courses.js';
import {
  createLesson, deleteLesson, findLesson, listStudentLessons, listTeacherLessons, updateLesson,
} from '../db/lessons.js';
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

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// JavaScript превращает 31 февраля в 3 марта, поэтому сравниваем результат с исходной датой.
function isDate(value) {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

async function lessonFields(input, teacherId) {
  const topic = text(input.topic);
  const room = text(input.room);
  const date = text(input.date);
  const start = text(input.start);
  const end = text(input.end);
  const textValid = topic && topic.length <= 120 && room && room.length <= 40;
  const timeValid = isDate(date) && isTime(start) && isTime(end) && start < end;
  if (!textValid || !timeValid) {
    throw httpError(400, 'Проверьте тему, аудиторию, дату и время начала и окончания.');
  }
  const courseId = readId(input.courseId);
  if (!await teachesCourse(teacherId, courseId)) throw httpError(403, 'Выберите одну из Ваших дисциплин.');
  return { courseId, topic, date, start, end, room };
}

export async function getLessons(req, res) {
  const { id, role } = req.user;
  res.json(role === 'teacher' ? await listTeacherLessons(id) : await listStudentLessons(id));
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
  await updateLesson(lesson.id, fields);
  res.json({ id: lesson.id });
}

export async function removeLesson(req, res) {
  const { id } = await ownedLesson(req);
  await deleteLesson(id);
  res.status(204).end();
}
