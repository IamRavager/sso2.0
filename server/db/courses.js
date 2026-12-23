import { db } from './pool.js';

export async function listTeacherCourses(teacherId) {
  const { rows } = await db.query(
    'SELECT id, title, group_name, join_code FROM courses WHERE teacher_id = $1 ORDER BY id', [teacherId],
  );
  return rows;
}

export async function listStudentCourses(studentId) {
  const { rows } = await db.query(
    `SELECT c.id, c.title, c.group_name
     FROM courses c JOIN enrollments e ON e.course_id = c.id
     WHERE e.student_id = $1 ORDER BY c.id`, [studentId],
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

export async function isEnrolled(studentId, courseId) {
  const { rowCount } = await db.query(
    'SELECT 1 FROM enrollments WHERE course_id = $1 AND student_id = $2', [courseId, studentId],
  );
  return rowCount > 0;
}
