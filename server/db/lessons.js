import { db } from './pool.js';

// Общая часть запросов преподавателя. Дату «сегодня» считаем по времени Алматы.
const lessonQuery = `
  SELECT l.id, l.course_id, l.topic, l.room, l.qr_code, l.qr_expires_at,
         to_char(l.lesson_date, 'YYYY-MM-DD') AS date,
         to_char(l.starts_at, 'HH24:MI') AS start,
         to_char(l.ends_at, 'HH24:MI') AS end,
         c.title, c.group_name, c.teacher_id,
         l.qr_expires_at > now() AS qr_active,
         l.lesson_date = (now() AT TIME ZONE 'Asia/Almaty')::date AS is_today,
         (SELECT count(*)::int FROM attendance a WHERE a.lesson_id = l.id) AS marked
  FROM lessons l
  JOIN courses c ON c.id = l.course_id`;

export async function listTeacherLessons(teacherId) {
  const { rows } = await db.query(
    `${lessonQuery} WHERE c.teacher_id = $1 ORDER BY l.lesson_date, l.starts_at`, [teacherId],
  );
  return rows;
}

// Код QR сюда не входит: студент должен получить его только на занятии.
export async function listStudentLessons(studentId) {
  const { rows } = await db.query(
    `SELECT l.id, l.course_id, l.topic, l.room,
            to_char(l.lesson_date, 'YYYY-MM-DD') AS date,
            to_char(l.starts_at, 'HH24:MI') AS start,
            to_char(l.ends_at, 'HH24:MI') AS end,
            c.title, c.group_name,
            a.lesson_id IS NOT NULL AS present
     FROM enrollments e
     JOIN courses c ON c.id = e.course_id
     JOIN lessons l ON l.course_id = c.id
     LEFT JOIN attendance a ON a.lesson_id = l.id AND a.student_id = e.student_id
     WHERE e.student_id = $1
     ORDER BY l.lesson_date, l.starts_at`, [studentId],
  );
  return rows;
}

export async function findLesson(id) {
  const { rows: [lesson] } = await db.query(`${lessonQuery} WHERE l.id = $1`, [id]);
  return lesson;
}

// Код приходит из адреса и может быть любым текстом, поэтому сравниваем его как текст.
export async function findLessonByQr(code) {
  const { rows: [lesson] } = await db.query(`${lessonQuery} WHERE l.qr_code::text = $1`, [code]);
  return lesson;
}

export async function createLesson({ courseId, topic, date, start, end, room }) {
  const { rows: [lesson] } = await db.query(
    `INSERT INTO lessons (course_id, topic, lesson_date, starts_at, ends_at, room)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [courseId, topic, date, start, end, room],
  );
  return lesson;
}

export async function updateLesson(id, { topic, date, start, end, room }) {
  await db.query(
    `UPDATE lessons SET topic = $2, lesson_date = $3, starts_at = $4, ends_at = $5, room = $6
     WHERE id = $1`, [id, topic, date, start, end, room],
  );
}

export async function deleteLesson(id) {
  await db.query('DELETE FROM lessons WHERE id = $1', [id]);
}

export async function saveLessonQr(id, code) {
  const { rows: [qr] } = await db.query(
    `UPDATE lessons SET qr_code = $2, qr_expires_at = now() + interval '5 minutes'
     WHERE id = $1 RETURNING qr_code, qr_expires_at`, [id, code],
  );
  return qr;
}

export async function closeLessonQr(id) {
  await db.query('UPDATE lessons SET qr_expires_at = now() WHERE id = $1', [id]);
}
