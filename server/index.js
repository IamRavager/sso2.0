import express from 'express';
import { fileURLToPath } from 'node:url';
import { auth, identify } from './auth.js';
import { lessons } from './lessons.js';
import { db, httpError } from './db.js';

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('Укажите DATABASE_URL и JWT_SECRET (минимум 32 символа) в .env.');
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.get('/api/health', async (req, res) => {
  await db.query('SELECT 1');
  res.json({ ok: true });
});
app.use('/api/auth', auth);
app.use('/api', identify, lessons);
app.use('/api', (req, res, next) => next(httpError(404, 'Маршрут API не найден.')));

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
app.use(express.static(dist));
app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === '23505') {
    return res.status(409).json({ error: 'В расписании уже есть занятие этой дисциплины на это время.' });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Проверьте формат JSON.' });
  }
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status < 500 ? error.message : 'Ошибка сервера. Попробуйте ещё раз.' });
});

const port = Number(process.env.PORT || 3001);
app.listen(port, '0.0.0.0', () => console.log(`Campus API: http://localhost:${port}`));
