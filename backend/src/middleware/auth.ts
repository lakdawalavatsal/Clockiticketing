import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthenticatedUser {
  userId: number;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Verifies the Bearer JWT from the Authorization header and attaches
 * the verified userId and role to req.user.
 */
export function requireAuth(jwtSecret: string) {
  if (!jwtSecret) {
    throw new Error('JWT secret is required');
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;

    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    try {
      const decoded = jwt.verify(token, jwtSecret);

      if (typeof decoded !== 'object' || decoded === null) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const { userId, role } = decoded as Record<string, unknown>;

      if (
        typeof userId !== 'number' ||
        !Number.isInteger(userId) ||
        userId <= 0 ||
        typeof role !== 'string' ||
        role.trim().length === 0
      ) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      req.user = { userId, role };
      next();
    } catch {
      res.status(401).json({ error: 'Authentication required' });
    }
  };
}

/**
 * Ensures the authenticated user has the 'admin' role.
 * Must be placed after requireAuth.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (req.user?.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }

  next();
}
