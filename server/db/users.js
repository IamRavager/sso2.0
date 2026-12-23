import { db } from './pool.js';

export async function findUserByEmail(email) {
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  return user;
}

// Возвращает undefined, если email уже занят.
export async function createUser({ name, email, passwordHash }) {
  const { rows: [user] } = await db.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id, name, email, role`, [name, email, passwordHash],
  );
  return user;
}
