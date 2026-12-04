import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

export function getJwtSecret() {
  return process.env.JWT_SECRET || 'vyapaarai-dev-fallback-secret-change-in-env';
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      businessId: user.businessId || null,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export const signOwnerToken = signAuthToken;

export async function requireAnyAuth(req, res, next) {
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

    if (user.role !== decoded.role) {
      return res.status(403).json({ error: 'Role verification failed.' });
    }

    req.user = user;
    req.businessId = user.businessId || null;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export async function requireOwnerAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Business owner authentication required. Please sign in.' });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret());

    const user = await User.findById(decoded.userId).select('-passwordHash').lean();
    if (!user) {
      return res.status(401).json({ error: 'User account not found.' });
    }

    if (!['owner', 'staff'].includes(user.role)) {
      return res.status(403).json({
        error: 'Access denied: Customer accounts cannot access Business Owner features.',
      });
    }

    if (!user.businessId || user.businessId !== decoded.businessId) {
      return res.status(403).json({ error: 'Tenant isolation check failed.' });
    }

    req.user = user;
    req.businessId = user.businessId;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export async function requireCustomerAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Customer authentication required. Please sign in.' });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret());

    const user = await User.findById(decoded.userId).select('-passwordHash').lean();
    if (!user) {
      return res.status(401).json({ error: 'Customer account not found.' });
    }

    if (user.role !== 'customer') {
      return res.status(403).json({
        error: 'Access denied: Please sign in with a Customer account.',
      });
    }

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export async function optionalCustomerAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next();
    }
    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.role !== 'customer') {
      return next();
    }
    const user = await User.findById(decoded.userId).select('-passwordHash').lean();
    if (user && user.role === 'customer') {
      req.customerUser = user;
    }
  } catch {
    // Guest fallback when token is absent or invalid
  }
  return next();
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
