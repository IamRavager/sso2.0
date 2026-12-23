import { db } from './pool.js';

export async function listAttendance(lesson) {
  const { rows } = await db.query(
    `SELECT u.id, u.name, a.source, a.marked_at
     FROM enrollments e JOIN users u ON u.id = e.student_id
     LEFT JOIN attendance a ON a.student_id = u.id AND a.lesson_id = $1
     WHERE e.course_id = $2 ORDER BY u.name`, [lesson.id, lesson.course_id],
  );
  return rows;
}

// Возвращает false, если отметка уже есть.
export async function addMark(lessonId, studentId, source, connection = db) {
  const { rowCount } = await connection.query(
    `INSERT INTO attendance (lesson_id, student_id, source) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING`, [lessonId, studentId, source],
  );
  return rowCount > 0;
}

export async function removeMark(lessonId, studentId) {
  await db.query('DELETE FROM attendance WHERE lesson_id = $1 AND student_id = $2', [lessonId, studentId]);
}
