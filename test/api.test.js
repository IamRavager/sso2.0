import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import pg from 'pg';

// Тесты работают в отдельной временной схеме и не трогают таблицы приложения.
const schema = `test_${randomUUID().replaceAll('-', '')}`;
const password = 'CampusDemo2026!';
const setup = new pg.Client({ connectionString: process.env.DATABASE_URL });
let db;
let server;
let baseUrl;
let teacher;
let student;

async function api(method, path, { token, body } = {}) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

async function login(email) {
  const { data } = await api('POST', '/auth/login', { body: { email, password } });
  return data.token;
}

function day(offset) {
  const date = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Almaty' }).format(date);
}

const lessonBody = { courseId: 1, topic: 'Тестовое занятие', date: day(0), start: '07:00', end: '08:00', room: 'А-1' };

async function createLesson(fields) {
  const { status, data } = await api('POST', '/lessons', { token: teacher, body: { ...lessonBody, ...fields } });
  assert.equal(status, 201);
  return data.id;
}

before(async () => {
  await setup.connect();
  await setup.query(`CREATE SCHEMA ${schema}`);
  await setup.query(`SET search_path TO ${schema}`);
  await setup.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  await setup.query(await readFile(new URL('../db/seed.sql', import.meta.url), 'utf8'));

  // Эти настройки читает pg, поэтому приложение подключаем только после них.
  process.env.PGOPTIONS = `-c search_path=${schema}`;
  process.env.PGAPPNAME = schema;
  process.env.JWT_SECRET = 'secret-for-tests-only-0123456789abcdef';
  const { app } = await import('../server/app.js');
  ({ db } = await import('../server/db/pool.js'));
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  teacher = await login('teacher@campus.test');
  student = await login('student@campus.test');
});

after(async () => {
  server?.closeAllConnections();
  server?.close();
  await db?.end();
  await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await setup.end();
});

test('регистрация создаёт студента и не возвращает хэш пароля', async () => {
  const body = { name: 'Новый студент', email: 'new@campus.test', password };
  const created = await api('POST', '/auth/register', { body });
  assert.equal(created.status, 201);
  assert.equal(created.data.user.role, 'student');
  assert.deepEqual(Object.keys(created.data.user).sort(), ['email', 'id', 'name', 'role']);

  const { rows: [user] } = await setup.query('SELECT password_hash FROM users WHERE email = $1', [body.email]);
  assert.match(user.password_hash, /^\$2b\$10\$/);

  assert.equal((await api('POST', '/auth/register', { body })).status, 409);
  assert.equal((await api('POST', '/auth/register', { body: { ...body, email: 'short@campus.test', password: '123' } })).status, 400);
});

test('вход: неверный пароль любой длины даёт 401, пустые поля дают 400', async () => {
  const email = 'student@campus.test';
  const success = await api('POST', '/auth/login', { body: { email, password } });
  assert.equal(success.status, 200);
  // В ответе не должно быть хэша пароля.
  assert.deepEqual(Object.keys(success.data.user).sort(), ['email', 'id', 'name', 'role']);
  assert.equal((await api('POST', '/auth/login', { body: { email, password: 'wrong-password' } })).status, 401);
  assert.equal((await api('POST', '/auth/login', { body: { email, password: '123' } })).status, 401);
  assert.equal((await api('POST', '/auth/login', { body: { email: 'nobody@campus.test', password } })).status, 401);
  assert.equal((await api('POST', '/auth/login', { body: { email } })).status, 400);
});

test('защищённые маршруты не пускают без действующего токена', async () => {
  assert.equal((await api('GET', '/lessons')).status, 401);
  assert.equal((await api('GET', '/lessons', { token: 'broken' })).status, 401);
  const profile = { id: 1, role: 'teacher' };
  const forged = jwt.sign(profile, 'another-secret');
  assert.equal((await api('GET', '/lessons', { token: forged })).status, 401);
  const expired = jwt.sign(profile, process.env.JWT_SECRET, { expiresIn: -1 });
  assert.equal((await api('GET', '/lessons', { token: expired })).status, 401);
});

test('занятие можно создать, прочитать, изменить и удалить', async () => {
  const id = await createLesson();
  const read = async () => (await api('GET', '/lessons', { token: teacher })).data.find(lesson => lesson.id === id);
  assert.equal((await read()).topic, lessonBody.topic);

  assert.equal((await api('PATCH', `/lessons/${id}`, { token: teacher, body: { topic: 'Новая тема' } })).status, 200);
  const changed = await read();
  assert.equal(changed.topic, 'Новая тема');
  assert.equal(changed.room, lessonBody.room);
  assert.equal(changed.date, lessonBody.date);
  assert.equal(changed.start, lessonBody.start);

  assert.equal((await api('DELETE', `/lessons/${id}`, { token: teacher })).status, 204);
  assert.equal(await read(), undefined);
  assert.equal((await api('DELETE', `/lessons/${id}`, { token: teacher })).status, 404);
});

test('некорректные данные занятия дают 400, занятое время даёт 409', async () => {
  const id = await createLesson();
  const post = fields => api('POST', '/lessons', { token: teacher, body: { ...lessonBody, ...fields } });
  assert.equal((await post({ date: '2027-02-31' })).status, 400);
  assert.equal((await post({ topic: ' ' })).status, 400);
  assert.equal((await post({ start: '09:00' })).status, 400);
  assert.equal((await post({})).status, 409);
  assert.equal((await api('PATCH', `/lessons/${id}`, { token: teacher, body: {} })).status, 400);
  assert.equal((await api('PATCH', `/lessons/${id}`, { token: teacher, body: { start: '09:00' } })).status, 400);
  await api('DELETE', `/lessons/${id}`, { token: teacher });
});

test('студент и другой преподаватель не могут управлять занятием', async () => {
  const id = await createLesson();
  await setup.query(
    `INSERT INTO users (name, email, password_hash, role)
     SELECT 'Другой преподаватель', 'other@campus.test', password_hash, 'teacher' FROM users WHERE id = 1`,
  );
  for (const token of [student, await login('other@campus.test')]) {
    assert.equal((await api('PATCH', `/lessons/${id}`, { token, body: { topic: 'Чужая тема' } })).status, 403);
    assert.equal((await api('GET', `/lessons/${id}/attendance`, { token })).status, 403);
    assert.equal((await api('POST', `/lessons/${id}/qr`, { token })).status, 403);
    assert.equal((await api('DELETE', `/lessons/${id}`, { token })).status, 403);
  }
  await api('DELETE', `/lessons/${id}`, { token: teacher });
});

test('студент записывается на курс по коду один раз', async () => {
  const body = { name: 'Студент без курса', email: 'join@campus.test', password };
  const { token } = (await api('POST', '/auth/register', { body })).data;
  const join = code => api('POST', '/courses/join', { token, body: { code } });
  assert.deepEqual((await api('GET', '/courses', { token })).data, []);
  assert.equal((await join('UNKNOWN')).status, 404);
  assert.equal((await join('web2301')).status, 201);
  assert.equal((await join('WEB2301')).status, 409);
  const { data: courses } = await api('GET', '/courses', { token });
  assert.equal(courses.length, 1);
  assert.equal('join_code' in courses[0], false);
});

test('преподаватель ставит и снимает отметку вручную', async () => {
  const id = await createLesson();
  const mark = present => api('PUT', `/lessons/${id}/attendance/2`, { token: teacher, body: { present } });
  const source = async () => (await api('GET', `/lessons/${id}/attendance`, { token: teacher })).data
    .find(person => person.id === 2).source;
  assert.equal((await mark(true)).status, 204);
  assert.equal(await source(), 'manual');
  assert.equal((await mark(false)).status, 204);
  assert.equal(await source(), null);
  assert.equal((await mark('да')).status, 400);
  await api('DELETE', `/lessons/${id}`, { token: teacher });
});

test('студент отмечается по QR один раз, даже если отправил два запроса сразу', async () => {
  const id = await createLesson();
  const { data: qr } = await api('POST', `/lessons/${id}/qr`, { token: teacher });
  const checkIn = token => api('POST', `/check-ins/${qr.qr_code}`, { token });

  // Повторное открытие не меняет код, а студент не видит его в расписании.
  const again = await api('POST', `/lessons/${id}/qr`, { token: teacher });
  assert.equal(again.data.qr_code, qr.qr_code);
  const { data: schedule } = await api('GET', '/lessons', { token: student });
  assert.equal(schedule.some(lesson => lesson.id === id), true);
  assert.equal(JSON.stringify(schedule).includes(qr.qr_code), false);
  assert.equal((await api('POST', '/check-ins/random-text', { token: student })).status, 404);

  const outsider = { name: 'Не с курса', email: 'outsider@campus.test', password };
  const { token } = (await api('POST', '/auth/register', { body: outsider })).data;
  assert.equal((await checkIn(token)).status, 403);

  const results = await Promise.all([checkIn(student), checkIn(student)]);
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
  const { rows } = await setup.query('SELECT student_id, source FROM attendance WHERE lesson_id = $1', [id]);
  assert.deepEqual(rows, [{ student_id: 2, source: 'qr' }]);
  await api('DELETE', `/lessons/${id}`, { token: teacher });
});

test('просроченный и закрытый QR не принимаются', async () => {
  const id = await createLesson();
  const open = async () => (await api('POST', `/lessons/${id}/qr`, { token: teacher })).data.qr_code;
  const expired = await open();
  await setup.query("UPDATE lessons SET qr_expires_at = now() - interval '1 second' WHERE id = $1", [id]);
  assert.equal((await api('POST', `/check-ins/${expired}`, { token: student })).status, 409);

  const closed = await open();
  assert.notEqual(closed, expired);
  assert.equal((await api('DELETE', `/lessons/${id}/qr`, { token: teacher })).status, 204);
  assert.equal((await api('POST', `/check-ins/${closed}`, { token: student })).status, 409);
  assert.equal((await api('POST', `/check-ins/${expired}`, { token: student })).status, 404);
  await api('DELETE', `/lessons/${id}`, { token: teacher });
});

test('QR работает только в день занятия', async () => {
  for (const offset of [-1, 1]) {
    const id = await createLesson({ date: day(offset) });
    assert.equal((await api('POST', `/lessons/${id}/qr`, { token: teacher })).status, 409);
    await api('DELETE', `/lessons/${id}`, { token: teacher });
  }

  const id = await createLesson();
  const { data: qr } = await api('POST', `/lessons/${id}/qr`, { token: teacher });
  await api('PATCH', `/lessons/${id}`, { token: teacher, body: { date: day(1) } });
  assert.equal((await api('POST', `/check-ins/${qr.qr_code}`, { token: student })).status, 409);
  await api('DELETE', `/lessons/${id}`, { token: teacher });
});

test('сервер продолжает работать после обрыва соединений с базой', async () => {
  assert.equal((await api('GET', '/health')).status, 200);
  // Закрываем только соединения этого теста: их видно по имени приложения.
  const { rowCount } = await setup.query(
    'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = $1', [schema],
  );
  assert.ok(rowCount > 0);
  // Даём пулу время заметить обрыв. Без обработчика ошибки процесс завершится здесь.
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal((await api('GET', '/health')).status, 200);
});
