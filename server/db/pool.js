import pg from 'pg';

export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });

// Без обработчика обрыв свободного соединения завершает весь процесс Node.js.
// Пул сам удаляет такое соединение и откроет новое при следующем запросе.
db.on('error', error => console.error('Потеряно соединение с PostgreSQL:', error.message));

// Все запросы внутри work выполняются на одном соединении: либо сохраняются вместе, либо отменяются.
export async function transaction(work) {
  const connection = await db.connect();
  try {
    await connection.query('BEGIN');
    const result = await work(connection);
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
}
