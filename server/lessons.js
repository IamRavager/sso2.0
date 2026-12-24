import { Router } from 'express';
import { db, httpError } from './db.js';
import { requireRole } from './auth.js';

export const lessons = Router();
const teacher = requireRole('teacher');
const student = requireRole('student');

function readId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw httpError(400, 'Некорректный номер записи.');
  }
  return id;
}

async function ownedLesson(req) {
  const { rows: [lesson] } = await db.query(
    `SELECT l.*, c.teacher_id FROM lessons l JOIN courses c ON c.id = l.course_id
     WHERE l.id = $1`, [readId(req.params.id)],
  );
  if (!lesson) throw httpError(404, 'Занятие не найдено.');
  if (lesson.teacher_id !== req.user.id) throw httpError(403, 'Это занятие другого преподавателя.');
  return lesson;
}

async function lessonFields(req) {
  const { courseId, date, start, end } = req.body ?? {};
  const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
  const room = typeof req.body?.room === 'string' ? req.body.room.trim() : '';
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const parsed = typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) ? new Date(date) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ||
      typeof start !== 'string' || typeof end !== 'string' || !time.test(start) ||
      !time.test(end) || start >= end || !topic || topic.length > 120 || !room || room.length > 40) {
    throw httpError(400, 'Проверь тему, аудиторию, дату и время начала и окончания.');
  }
  const id = readId(courseId);
  const { rowCount } = await db.query('SELECT id FROM courses WHERE id = $1 AND teacher_id = $2', [id, req.user.id]);
  if (!rowCount) throw httpError(403, 'Выбери одну из своих дисциплин.');
  return [id, topic, date, start, end, room];
}

lessons.get('/courses', async (req, res) => {
  const { rows } = await db.query(
    `SELECT c.id, c.title, c.group_name,
            CASE WHEN $2 = 'teacher' THEN c.join_code END AS join_code
     FROM courses c
     WHERE ($2 = 'teacher' AND c.teacher_id = $1)
        OR ($2 = 'student' AND EXISTS (
          SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $1))
     ORDER BY c.id`, [req.user.id, req.user.role],
  );
  res.json(rows);
});

lessons.post('/courses/join', student, async (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code || code.length > 30) throw httpError(400, 'Введите код курса.');
  const { rows: [course] } = await db.query('SELECT id FROM courses WHERE join_code = $1', [code]);
  if (!course) throw httpError(404, 'Курс с таким кодом не найден.');
  const { rowCount } = await db.query(
    'INSERT INTO enrollments (course_id, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [course.id, req.user.id],
  );
  if (!rowCount) throw httpError(409, 'Ты уже записан на этот курс.');
  res.status(201).json({ courseId: course.id });
});

lessons.get('/lessons', async (req, res) => {
  const { rows } = await db.query(
    `SELECT l.id, l.course_id, l.topic, l.room, c.title, c.group_name, u.name AS teacher_name,
            to_char(l.lesson_date, 'YYYY-MM-DD') AS date,
            to_char(l.starts_at, 'HH24:MI') AS start, to_char(l.ends_at, 'HH24:MI') AS end,
            CASE WHEN $2 = 'teacher' AND l.qr_expires_at > now() THEN l.qr_code END AS qr_code,
            CASE WHEN $2 = 'teacher' AND l.qr_expires_at > now() THEN l.qr_expires_at END AS qr_expires_at,
            EXISTS (SELECT 1 FROM attendance a WHERE a.lesson_id = l.id AND a.student_id = $1) AS present,
            (SELECT count(*)::int FROM enrollments e WHERE e.course_id = c.id) AS total,
            (SELECT count(*)::int FROM attendance a WHERE a.lesson_id = l.id) AS marked
     FROM lessons l JOIN courses c ON c.id = l.course_id JOIN users u ON u.id = c.teacher_id
     WHERE ($2 = 'teacher' AND c.teacher_id = $1)
        OR ($2 = 'student' AND EXISTS (
          SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $1))
     ORDER BY l.lesson_date, l.starts_at, l.id`, [req.user.id, req.user.role],
  );
  res.json(rows);
});

lessons.post('/lessons', teacher, async (req, res) => {
  const fields = await lessonFields(req);
  const { rows: [lesson] } = await db.query(
    `INSERT INTO lessons (course_id, topic, lesson_date, starts_at, ends_at, room)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, fields,
  );
  res.status(201).json(lesson);
});

lessons.patch('/lessons/:id', teacher, async (req, res) => {
  const lesson = await ownedLesson(req);
  const fields = await lessonFields(req);
  if (fields[0] !== lesson.course_id) {
    throw httpError(400, 'Дисциплину существующего занятия изменить нельзя.');
  }
  const { rowCount } = await db.query(
    `UPDATE lessons SET topic = $2, lesson_date = $3, starts_at = $4, ends_at = $5, room = $6
     WHERE course_id = $1 AND id = $7`, [...fields, lesson.id],
  );
  if (!rowCount) throw httpError(404, 'Занятие не найдено.');
  res.json({ id: lesson.id });
});

lessons.delete('/lessons/:id', teacher, async (req, res) => {
  const { id } = await ownedLesson(req);
  await db.query('DELETE FROM lessons WHERE id = $1', [id]);
  res.status(204).end();
});
