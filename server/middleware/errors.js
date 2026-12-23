import { httpError } from '../errors.js';

export function apiNotFound(req, res, next) {
  next(httpError(404, 'Маршрут API не найден.'));
}

// Express распознаёт обработчик ошибок по четырём параметрам.
export function handleError(error, req, res, next) {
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
}
