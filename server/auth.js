import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db, httpError } from './db.js';

export const auth = Router();

function account(user) {
  const { id, name, email, role } = user;
  const profile = { id, name, email, role };
  const token = jwt.sign(profile, process.env.JWT_SECRET, { expiresIn: '8h' });
  return { user: profile, token };
}

function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (!email || typeof password !== 'string' || !password) {
    throw httpError(400, 'Укажите email и пароль.');
  }
  return { email, password };
}

// Требования к новому аккаунту. При входе они не нужны: неподходящий пароль просто неверный.
function checkNewCredentials({ email, password }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      password.length < 8 || Buffer.byteLength(password) > 72) {
    throw httpError(400, 'Укажите email и пароль длиной от 8 символов (до 72 байт).');
  }
}

auth.post('/register', async (req, res) => {
  const { email, password } = credentials(req.body);
  checkNewCredentials({ email, password });
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2 || name.length > 80) throw httpError(400, 'Введите имя от 2 до 80 символов.');
  const hash = await bcrypt.hash(password, 10);
  const { rows: [user] } = await db.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id, name, email, role`, [name, email, hash],
  );
  if (!user) throw httpError(409, 'Такой email уже зарегистрирован.');
  res.status(201).json(account(user));
});

auth.post('/login', async (req, res) => {
  const { email, password } = credentials(req.body);
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  if (!user || !await bcrypt.compare(password, user.password_hash)) {
    throw httpError(401, 'Неверный email или пароль.');
  }
  res.json(account(user));
});

export function identify(req, res, next) {
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return next(httpError(401, 'Войдите в аккаунт, чтобы продолжить.'));
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return next(httpError(401, 'Срок входа истёк. Войдите снова.'));
  }
  next();
}

export function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return next(httpError(403, 'Для этого действия нужна другая роль.'));
    next();
  };
}
