BEGIN;
SET LOCAL TIME ZONE 'Asia/Almaty';

-- Демо-аккаунты используют пароль CampusDemo2026!
INSERT INTO users (name, email, password_hash, role) VALUES
  ('Асем Преподаватель', 'teacher@campus.test', '$2b$10$9n7/Qa5aKZjPvkshSvqw3OJ9Vy0DP1lJOe6AV.TkwHhiZwJattpnW', 'teacher'),
  ('Амир Студент', 'student@campus.test', '$2b$10$9n7/Qa5aKZjPvkshSvqw3OJ9Vy0DP1lJOe6AV.TkwHhiZwJattpnW', 'student'),
  ('Амина Жумабекова', 'amina@campus.test', '$2b$10$9n7/Qa5aKZjPvkshSvqw3OJ9Vy0DP1lJOe6AV.TkwHhiZwJattpnW', 'student'),
  ('Ерлан Омаров', 'erlan@campus.test', '$2b$10$9n7/Qa5aKZjPvkshSvqw3OJ9Vy0DP1lJOe6AV.TkwHhiZwJattpnW', 'student');

INSERT INTO courses (teacher_id, title, group_name, join_code)
SELECT id, course.title, course.group_name, course.join_code
FROM users CROSS JOIN (VALUES
  ('Веб-разработка', 'SE-23-01', 'WEB2301'),
  ('Базы данных', 'SE-23-02', 'DB2302'),
  ('Проектирование интерфейсов', 'SE-23-01', 'UX2301')
) AS course(title, group_name, join_code)
WHERE email = 'teacher@campus.test';

INSERT INTO enrollments (course_id, student_id)
SELECT courses.id, users.id FROM courses CROSS JOIN users WHERE users.role = 'student';

INSERT INTO lessons (course_id, topic, lesson_date, starts_at, ends_at, room)
SELECT courses.id, demo.topic, current_date + demo.day_offset,
       demo.starts_at::time, demo.ends_at::time, demo.room
FROM courses JOIN (VALUES
  ('WEB2301', -2, 'HTTP и клиент-серверная модель', '10:00', '11:20', 'А-312'),
  ('DB2302', -1, 'Схема данных и связи', '13:00', '14:20', 'Б-205'),
  ('WEB2301', 0, 'REST API и маршрутизация', '10:00', '11:20', 'А-312'),
  ('DB2302', 0, 'SQL-запросы и индексы', '13:00', '14:20', 'Б-205'),
  ('UX2301', 0, 'Прототипирование интерфейсов', '15:00', '16:20', 'А-410'),
  ('WEB2301', 1, 'Формы и валидация', '10:00', '11:20', 'А-312'),
  ('UX2301', 3, 'Пользовательские сценарии', '12:00', '13:20', 'А-410')
) AS demo(join_code, day_offset, topic, starts_at, ends_at, room)
ON courses.join_code = demo.join_code;

INSERT INTO attendance (lesson_id, student_id, marked_at, source)
SELECT lessons.id, enrollments.student_id,
       (lessons.lesson_date + lessons.starts_at) AT TIME ZONE 'Asia/Almaty', 'manual'
FROM lessons JOIN enrollments USING (course_id)
WHERE lessons.lesson_date < current_date
  AND NOT (lessons.lesson_date = current_date - 1
           AND enrollments.student_id = (SELECT id FROM users WHERE email = 'student@campus.test'));

COMMIT;
