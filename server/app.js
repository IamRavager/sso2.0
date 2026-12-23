import express from 'express';
import { fileURLToPath } from 'node:url';
import { db } from './db/pool.js';
import { identify } from './middleware/auth.js';
import { apiNotFound, handleError } from './middleware/errors.js';
import { authRoutes } from './routes/auth.js';
import { checkInRoutes } from './routes/checkIns.js';
import { courseRoutes } from './routes/courses.js';
import { lessonRoutes } from './routes/lessons.js';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.get('/api/health', async (req, res) => {
  await db.query('SELECT 1');
  res.json({ ok: true });
});

app.use('/api/auth', authRoutes);
// Все маршруты ниже доступны только с действующим токеном.
app.use('/api', identify);
app.use('/api/courses', courseRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/check-ins', checkInRoutes);
app.use('/api', apiNotFound);

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
app.use(express.static(dist));
app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }));

app.use(handleError);
