import { today } from './dates.js';

const course = { id: 1, title: 'Веб-разработка', group_name: 'SE-23-01', join_code: 'WEB2301' };
const schedule = [{ id: 1, course_id: 1, title: course.title, group_name: course.group_name,
  topic: 'REST API и маршрутизация', date: today(), start: '10:00', end: '11:20',
  room: 'А-312', present: false, marked: 0 }];

export async function request(path, { body } = {}) {
  if (path === '/auth/login') {
    const teacher = body.email === 'teacher@campus.test';
    const user = teacher
      ? { name: 'Айдана Каримова', role: 'teacher' }
      : { name: 'Данияр Садыков', role: 'student' };
    return { user, token: 'preview' };
  }
  if (path === '/lessons' && !body) return schedule;
  if (path === '/courses') return [course];
  throw new Error('Эта операция будет доступна после подключения API.');
}
