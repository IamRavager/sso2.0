// Создаёт таблицы и демо-данные, если база ещё пустая. Запускается на Render перед сервером.
import { readFile } from 'node:fs/promises';
import { db } from '../server/db/pool.js';

const { rows } = await db.query("SELECT to_regclass('users') IS NOT NULL AS ready");

if (rows[0].ready) {
  // Разовое переименование демо-аккаунтов в уже созданной базе.
  await db.query("UPDATE users SET name = 'Асем Преподаватель' WHERE email = 'teacher@campus.test' AND name = 'Айдана Каримова'");
  await db.query("UPDATE users SET name = 'Амир Студент' WHERE email = 'student@campus.test' AND name = 'Данияр Садыков'");
  console.log('Таблицы уже есть, имена демо-аккаунтов проверены.');
} else {
  await db.query(await readFile(new URL('schema.sql', import.meta.url), 'utf8'));
  await db.query(await readFile(new URL('seed.sql', import.meta.url), 'utf8'));
  console.log('Созданы таблицы и демо-данные.');
}

await db.end();
