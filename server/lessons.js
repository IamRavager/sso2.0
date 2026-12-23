import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { db, httpError } from './db.js';
import { requireRole } from './auth.js';

export const lessons = Router();
const teacher = requireRole('teacher');
const student = requireRole('student');
// Дату сравнивает PostgreSQL: часовой пояс сервера может отличаться от Алматы.
const isToday = "lesson_date = (now() AT TIME ZONE 'Asia/Almaty')::date";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw httpError(400, 'Некорректный номер записи.');
  }
  return id;
}

async function ownedLesson(req) {
  const { rows: [lesson] } = await db.query(
    `SELECT l.*, c.teacher_id, l.${isToday} AS is_today,
            to_char(l.lesson_date, 'YYYY-MM-DD') AS date,
            to_char(l.starts_at, 'HH24:MI') AS start, to_char(l.ends_at, 'HH24:MI') AS end
     FROM lessons l JOIN courses c ON c.id = l.course_id
     WHERE l.id = $1`, [readId(req.params.id)],
  );
  if (!lesson) throw httpError(404, 'Занятие не найдено.');
  if (lesson.teacher_id !== req.user.id) throw httpError(403, 'Это занятие другого преподавателя.');
  return lesson;
}

async function lessonFields(input, teacherId) {
  const { courseId, date, start, end } = input;
  const topic = typeof input.topic === 'string' ? input.topic.trim() : '';
  const room = typeof input.room === 'string' ? input.room.trim() : '';
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const parsed = typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) ? new Date(date) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ||
      typeof start !== 'string' || typeof end !== 'string' || !time.test(start) ||
      !time.test(end) || start >= end || !topic || topic.length > 120 || !room || room.length > 40) {
    throw httpError(400, 'Проверьте тему, аудиторию, дату и время начала и окончания.');
  }
  const id = readId(courseId);
  const { rowCount } = await db.query('SELECT id FROM courses WHERE id = $1 AND teacher_id = $2', [id, teacherId]);
  if (!rowCount) throw httpError(403, 'Выберите одну из Ваших дисциплин.');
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
  const fields = await lessonFields(req.body ?? {}, req.user.id);
  const { rows: [lesson] } = await db.query(
    `INSERT INTO lessons (course_id, topic, lesson_date, starts_at, ends_at, room)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, fields,
  );
  res.status(201).json(lesson);
});

lessons.patch('/lessons/:id', teacher, async (req, res) => {
  const lesson = await ownedLesson(req);
  const { course_id: courseId, topic, date, start, end, room } = lesson;
  const current = { courseId, topic, date, start, end, room };
  const changes = req.body ?? {};
  if (!Object.keys(current).some(key => key in changes)) {
    throw httpError(400, 'Укажите хотя бы одно поле занятия.');
  }
  // Непереданные поля остаются прежними, а проверяется занятие целиком.
  const fields = await lessonFields({ ...current, ...changes }, req.user.id);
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

lessons.get('/lessons/:id/attendance', teacher, async (req, res) => {
  const lesson = await ownedLesson(req);
  const { rows } = await db.query(
    `SELECT u.id, u.name, a.source, a.marked_at
     FROM enrollments e JOIN users u ON u.id = e.student_id
     LEFT JOIN attendance a ON a.student_id = u.id AND a.lesson_id = $1
     WHERE e.course_id = $2 ORDER BY u.name`, [lesson.id, lesson.course_id],
  );
  res.json(rows);
});

lessons.put('/lessons/:id/attendance/:studentId', teacher, async (req, res) => {
  const lesson = await ownedLesson(req);
  const studentId = readId(req.params.studentId);
  if (typeof req.body?.present !== 'boolean') throw httpError(400, 'Укажите значение present.');
  const { rowCount } = await db.query(
    'SELECT 1 FROM enrollments WHERE course_id = $1 AND student_id = $2',
    [lesson.course_id, studentId],
  );
  if (!rowCount) throw httpError(404, 'Студент не записан на этот курс.');
  if (req.body.present) {
    await db.query(
      `INSERT INTO attendance (lesson_id, student_id, source) VALUES ($1, $2, 'manual')
       ON CONFLICT DO NOTHING`, [lesson.id, studentId],
    );
  } else {
    await db.query('DELETE FROM attendance WHERE lesson_id = $1 AND student_id = $2', [lesson.id, studentId]);
  }
  res.status(204).end();
});

lessons.post('/lessons/:id/qr', teacher, async (req, res) => {
  const { id, is_today: today } = await ownedLesson(req);
  if (!today) throw httpError(409, 'QR можно открыть только в день занятия.');
  const { rows: [qr] } = await db.query(
    `UPDATE lessons SET
       qr_code = CASE WHEN qr_expires_at > now() THEN qr_code ELSE $2 END,
       qr_expires_at = CASE WHEN qr_expires_at > now() THEN qr_expires_at ELSE now() + interval '5 minutes' END
     WHERE id = $1 RETURNING qr_code, qr_expires_at`, [id, randomUUID()],
  );
  if (!qr) throw httpError(404, 'Занятие не найдено.');
  res.json(qr);
});

lessons.delete('/lessons/:id/qr', teacher, async (req, res) => {
  const { id } = await ownedLesson(req);
  await db.query('UPDATE lessons SET qr_expires_at = now() WHERE id = $1 AND qr_code IS NOT NULL', [id]);
  res.status(204).end();
});

lessons.post('/check-ins/:code', student, async (req, res) => {
  if (!uuid.test(req.params.code)) throw httpError(404, 'QR-код не найден.');
  const connection = await db.connect();
  try {
    await connection.query('BEGIN');
    // Блокировка связывает проверку QR и запись отметки в одну операцию.
    const { rows: [lesson] } = await connection.query(
      `SELECT id, course_id, topic, qr_expires_at, ${isToday} AS is_today FROM lessons
       WHERE qr_code = $1 FOR UPDATE`, [req.params.code],
    );
    if (!lesson) throw httpError(404, 'Этот QR-код больше не действует.');
    if (new Date(lesson.qr_expires_at).getTime() <= Date.now()) {
      throw httpError(409, 'Время отметки истекло. Попроси преподавателя открыть новый QR.');
    }
    // Занятие могли перенести на другой день, пока QR ещё действует.
    if (!lesson.is_today) throw httpError(409, 'Отметиться можно только в день занятия.');
    const { rowCount: enrolled } = await connection.query(
      'SELECT 1 FROM enrollments WHERE course_id = $1 AND student_id = $2',
      [lesson.course_id, req.user.id],
    );
    if (!enrolled) throw httpError(403, 'Ты не записан на это занятие.');
    const { rowCount: inserted } = await connection.query(
      `INSERT INTO attendance (lesson_id, student_id, source) VALUES ($1, $2, 'qr')
       ON CONFLICT DO NOTHING`, [lesson.id, req.user.id],
    );
    if (!inserted) throw httpError(409, 'Ты уже отмечен на этом занятии.');
    await connection.query('COMMIT');
    res.status(201).json({ topic: lesson.topic });
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
});
