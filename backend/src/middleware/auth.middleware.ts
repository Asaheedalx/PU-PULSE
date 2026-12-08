import { NextFunction, Request, Response } from 'express';
import { AuthMode, hasPermission, Permission, UserRole } from '../constants/roles';
import { AuthTokenPayload, verifyAccessToken } from '../services/token.service';

export interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

export function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Missing or invalid Authorization Bearer token.',
      },
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    req.auth = verifyAccessToken(token);
    next();
  } catch {
    res.status(401).json({
      error: {
        code: 'INVALID_TOKEN',
        message: 'Access token is invalid or expired.',
      },
    });
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      });
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: `Role "${req.auth.role}" is not permitted to access this resource.`,
        },
      });
      return;
    }

    next();
  };
}

export function requirePermissions(...required: Permission[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      });
      return;
    }

    const allowed = required.every((perm) => hasPermission(req.auth!.role, perm));
    if (!allowed) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have the required permissions for this action.',
        },
      });
      return;
    }

    next();
  };
}

export function requireAuthMode(...allowedModes: AuthMode[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      });
      return;
    }

    if (!allowedModes.includes(req.auth.mode)) {
      res.status(403).json({
        error: {
          code: 'INVALID_AUTH_MODE',
          message: `This endpoint requires one of modes: ${allowedModes.join(', ')}.`,
        },
      });
      return;
    }

    next();
  };
}

