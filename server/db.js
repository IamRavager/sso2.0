import pg from 'pg';

export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

// Без обработчика обрыв свободного соединения завершает весь процесс Node.js.
// Пул сам удаляет такое соединение и откроет новое при следующем запросе.
db.on('error', error => console.error('Потеряно соединение с PostgreSQL:', error.message));

export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
