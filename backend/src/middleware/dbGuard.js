import { getDbStatus } from '../config/db.js';

export function dbHealthGuard(req, res, next) {
  // Allow health and error-simulation reset endpoints through
  if (req.path === '/health' || req.path.startsWith('/system/db-toggle')) {
    return next();
  }

  const status = getDbStatus();
  if (!status.connected) {
    return res.status(503).json({
      error: 'Database connection unavailable',
      code: 'DB_UNAVAILABLE',
      message:
        'Database connection is currently unavailable. Workflow states are preserved and operations can safely resume once connectivity is restored.',
      dbStatus: status,
    });
  }
  return next();
}
