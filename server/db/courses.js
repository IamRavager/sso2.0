import { db } from './pool.js';

export async function listCourses({ id, role }) {
  const { rows } = await db.query(
    `SELECT c.id, c.title, c.group_name,
            CASE WHEN $2 = 'teacher' THEN c.join_code END AS join_code
     FROM courses c
     WHERE ($2 = 'teacher' AND c.teacher_id = $1)
        OR ($2 = 'student' AND EXISTS (
          SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $1))
     ORDER BY c.id`, [id, role],
  );
  return rows;
}

export async function findCourseByCode(code) {
  const { rows: [course] } = await db.query('SELECT id FROM courses WHERE join_code = $1', [code]);
  return course;
}

export async function teachesCourse(teacherId, courseId) {
  const { rowCount } = await db.query(
    'SELECT 1 FROM courses WHERE id = $1 AND teacher_id = $2', [courseId, teacherId],
  );
  return rowCount > 0;
}

// Возвращает false, если студент уже записан.
export async function enroll(studentId, courseId) {
  const { rowCount } = await db.query(
    'INSERT INTO enrollments (course_id, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [courseId, studentId],
  );
  return rowCount > 0;
}

export async function isEnrolled(studentId, courseId, connection = db) {
  const { rowCount } = await connection.query(
    'SELECT 1 FROM enrollments WHERE course_id = $1 AND student_id = $2', [courseId, studentId],
  );
  return rowCount > 0;
}
