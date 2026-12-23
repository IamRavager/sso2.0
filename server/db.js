import pg from 'pg';

export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
