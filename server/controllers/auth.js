import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createUser, findUserByEmail } from '../db/users.js';
import { httpError } from '../errors.js';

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

export async function register(req, res) {
  const { email, password } = credentials(req.body);
  checkNewCredentials({ email, password });
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2 || name.length > 80) throw httpError(400, 'Введите имя от 2 до 80 символов.');
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUser({ name, email, passwordHash });
  if (!user) throw httpError(409, 'Такой email уже зарегистрирован.');
  res.status(201).json(account(user));
}

export async function login(req, res) {
  const { email, password } = credentials(req.body);
  const user = await findUserByEmail(email);
  if (!user || !await bcrypt.compare(password, user.password_hash)) {
    throw httpError(401, 'Неверный email или пароль.');
  }
  res.json(account(user));
}
