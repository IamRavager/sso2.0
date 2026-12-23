import { enroll, findCourseByCode, listStudentCourses, listTeacherCourses } from '../db/courses.js';
import { httpError } from '../errors.js';

export async function getCourses(req, res) {
  const { id, role } = req.user;
  res.json(role === 'teacher' ? await listTeacherCourses(id) : await listStudentCourses(id));
}

export async function joinCourse(req, res) {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code || code.length > 30) throw httpError(400, 'Введите код курса.');
  const course = await findCourseByCode(code);
  if (!course) throw httpError(404, 'Курс с таким кодом не найден.');
  if (!await enroll(req.user.id, course.id)) throw httpError(409, 'Ты уже записан на этот курс.');
  res.status(201).json({ courseId: course.id });
}
