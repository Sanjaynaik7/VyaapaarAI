import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

export function getJwtSecret() {
  return process.env.JWT_SECRET || 'vyapaarai-dev-fallback-secret-change-in-env';
}

export function signOwnerToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      businessId: user.businessId,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export async function requireOwnerAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret());

    const user = await User.findById(decoded.userId).select('-passwordHash').lean();
    if (!user) {
      return res.status(401).json({ error: 'User account not found.' });
    }

    if (!user.businessId || user.businessId !== decoded.businessId) {
      return res.status(403).json({ error: 'Tenant isolation check failed.' });
    }

    req.user = user;
    req.businessId = user.businessId;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function enforceTenantParam(paramKey = 'businessId') {
  return (req, res, next) => {
    const targetBusinessId = req.params[paramKey] || req.body?.businessId || req.query?.businessId;
    if (targetBusinessId && targetBusinessId !== req.businessId) {
      return res.status(403).json({
        error: 'Access denied: Cross-business tenant access is strictly forbidden.',
      });
    }
    return next();
  };
}
