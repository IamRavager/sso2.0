import { db } from './pool.js';

// Дату сравнивает PostgreSQL: часовой пояс сервера может отличаться от Алматы.
const isToday = "lesson_date = (now() AT TIME ZONE 'Asia/Almaty')::date";

export async function listLessons({ id, role }) {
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
     ORDER BY l.lesson_date, l.starts_at, l.id`, [id, role],
  );
  return rows;
}

export async function findLesson(id) {
  const { rows: [lesson] } = await db.query(
    `SELECT l.id, l.course_id, l.topic, l.room, c.teacher_id, l.${isToday} AS is_today,
            to_char(l.lesson_date, 'YYYY-MM-DD') AS date,
            to_char(l.starts_at, 'HH24:MI') AS start, to_char(l.ends_at, 'HH24:MI') AS end
     FROM lessons l JOIN courses c ON c.id = l.course_id
     WHERE l.id = $1`, [id],
  );
  return lesson;
}

export async function createLesson({ courseId, topic, date, start, end, room }) {
  const { rows: [lesson] } = await db.query(
    `INSERT INTO lessons (course_id, topic, lesson_date, starts_at, ends_at, room)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [courseId, topic, date, start, end, room],
  );
  return lesson;
}

// Возвращает false, если занятие успели удалить.
export async function updateLesson(id, { topic, date, start, end, room }) {
  const { rowCount } = await db.query(
    `UPDATE lessons SET topic = $2, lesson_date = $3, starts_at = $4, ends_at = $5, room = $6
     WHERE id = $1`, [id, topic, date, start, end, room],
  );
  return rowCount > 0;
}

export async function deleteLesson(id) {
  await db.query('DELETE FROM lessons WHERE id = $1', [id]);
}

// Если QR ещё действует, возвращает его. Иначе сохраняет новый код на 5 минут.
export async function openLessonQr(id, newCode) {
  const { rows: [qr] } = await db.query(
    `UPDATE lessons SET
       qr_code = CASE WHEN qr_expires_at > now() THEN qr_code ELSE $2 END,
       qr_expires_at = CASE WHEN qr_expires_at > now() THEN qr_expires_at ELSE now() + interval '5 minutes' END
     WHERE id = $1 RETURNING qr_code, qr_expires_at`, [id, newCode],
  );
  return qr;
}

export async function closeLessonQr(id) {
  await db.query('UPDATE lessons SET qr_expires_at = now() WHERE id = $1 AND qr_code IS NOT NULL', [id]);
}

// FOR UPDATE блокирует занятие до конца транзакции, чтобы QR не закрыли между проверкой и отметкой.
export async function lockLessonByQr(code, connection) {
  const { rows: [lesson] } = await connection.query(
    `SELECT id, course_id, topic, qr_expires_at, ${isToday} AS is_today FROM lessons
     WHERE qr_code = $1 FOR UPDATE`, [code],
  );
  return lesson;
}
