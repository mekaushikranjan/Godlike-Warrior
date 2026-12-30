import type { Request, Response, NextFunction } from 'express';
import {
  DEFAULT_ROLE_PERMISSIONS,
  type Permission,
  type RoleKey,
} from '../shared';
import { verifyAccessToken } from '../lib/crypto';
import { prisma } from '../lib/prisma';

export interface AuthenticatedUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  role: RoleKey;
  permissions: Permission[];
  totpEnabled: boolean;
  totpVerified: boolean;
  collegeId: string | null;
  collegeStatus: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        collegeAdminOf: {
          select: { id: true, status: true },
        },
      },
    });

    if (!user || !user.isActive || user.isSuspended) {
      return res.status(403).json({ error: 'Account inactive or suspended' });
    }
    if (
      (decoded.tokenVersion ?? 0) !== user.tokenVersion
    ) {
      return res.status(401).json({ error: 'Session invalidated. Please sign in again.' });
    }

    const basePermissions = DEFAULT_ROLE_PERMISSIONS[user.role as RoleKey] || [];
    const customPerms = Array.isArray(user.customPermissions)
      ? (user.customPermissions as Permission[])
      : [];
    const mergedPermissions = Array.from(new Set([...basePermissions, ...customPerms]));

    req.user = {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      role: user.role as RoleKey,
      permissions: mergedPermissions,
      totpEnabled: user.totpEnabled,
      totpVerified: decoded.totpVerified,
      collegeId: user.collegeAdminOf?.id ?? null,
      collegeStatus: user.collegeAdminOf?.status ?? null,
    };

    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Mandatory TOTP 2FA gate (PDF §2.2 step 9 & §3.3)
export function requireAdminTotp(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const needsTotp =
    req.user.role === 'SUPER_ADMIN' ||
    (req.user.role === 'COLLEGE_ADMIN' && req.user.collegeStatus === 'APPROVED');

  if (needsTotp && (!req.user.totpEnabled || !req.user.totpVerified)) {
    return res.status(403).json({
      error: 'Two-factor authentication (TOTP) setup and verification required before admin access opens.',
      code: 'TOTP_REQUIRED',
    });
  }

  return next();
}

export function requirePermission(...required: Permission[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const hasAll = required.every((perm) => req.user!.permissions.includes(perm));
    if (!hasAll) {
      return res.status(403).json({
        error: 'Insufficient permissions for this action',
        requiredPermissions: required,
      });
    }
    return next();
  };
}

// Enforces PDF §2.6: "A college admin never touches another college's data."
export function assertCollegeOwnership(req: Request, targetCollegeId: string): boolean {
  if (!req.user) return false;
  if (req.user.role === 'SUPER_ADMIN') return true;
  return req.user.collegeId === targetCollegeId;
}
