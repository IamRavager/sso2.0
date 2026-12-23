import jwt from 'jsonwebtoken';
import { httpError } from '../errors.js';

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
