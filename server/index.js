import { app } from './app.js';

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('Укажите DATABASE_URL и JWT_SECRET (минимум 32 символа) в .env.');
}

const port = Number(process.env.PORT || 3001);
app.listen(port, '0.0.0.0', () => console.log(`Campus API: http://localhost:${port}`));
