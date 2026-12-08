import { Router, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User';
import { Invitation } from '../models/Invitation';
import { AUTH_MODES, ROLE_PERMISSIONS } from '../constants/roles';
import { sha256 } from '../utils/crypto';
import { signTrainingToken } from '../services/token.service';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.middleware';
import { AppError } from '../middleware/error.middleware';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const acceptInviteSchema = z.object({
  token: z.string().min(16),
  fullName: z.string().trim().min(2).max(120).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

/**
 * POST /api/v1/auth/login
 * Email + password login for Training Mode (Admin, Supervisor, RATECH, Polling Agent).
 */
router.post('/login', async (req, res: Response, next: NextFunction) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended. Contact an administrator.');
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const accessToken = signTrainingToken({
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
      wardCode: user.wardCode,
      puId: user.assignedPuId,
    });

    res.status(200).json({
      accessToken,
      mode: AUTH_MODES.TRAINING,
      user: user.toJSON(),
      permissions: ROLE_PERMISSIONS[user.role],
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/auth/accept-invite
 * Completes onboarding for an Admin-invited user by setting their password.
 */
router.post('/accept-invite', async (req, res: Response, next: NextFunction) => {
  try {
    const { token, fullName, password } = acceptInviteSchema.parse(req.body);
    const tokenHash = sha256(token.trim());

    const invitation = await Invitation.findOne({ tokenHash });
    if (!invitation) {
      throw new AppError(400, 'INVALID_INVITE', 'Invitation token is invalid.');
    }
    if (invitation.revokedAt) {
      throw new AppError(400, 'INVITE_REVOKED', 'This invitation has been revoked.');
    }
    if (invitation.acceptedAt) {
      throw new AppError(409, 'INVITE_ALREADY_USED', 'This invitation has already been accepted.');
    }
    if (invitation.expiresAt.getTime() <= Date.now()) {
      throw new AppError(400, 'INVITE_EXPIRED', 'This invitation has expired.');
    }

    const existingUser = await User.findOne({ email: invitation.email });
    if (existingUser) {
      throw new AppError(409, 'USER_EXISTS', 'A user account with this email already exists.');
    }

    const resolvedName = fullName || invitation.fullName || invitation.email.split('@')[0];
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      fullName: resolvedName,
      email: invitation.email,
      passwordHash,
      role: invitation.role,
      wardCode: invitation.wardCode,
      assignedPuId: invitation.assignedPuId,
      invitedBy: invitation.invitedBy,
      status: 'ACTIVE',
      lastLoginAt: new Date(),
    });

    invitation.acceptedAt = new Date();
    await invitation.save();

    const accessToken = signTrainingToken({
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
      wardCode: user.wardCode,
      puId: user.assignedPuId,
    });

    res.status(201).json({
      message: 'Account activated successfully.',
      accessToken,
      mode: AUTH_MODES.TRAINING,
      user: user.toJSON(),
      permissions: ROLE_PERMISSIONS[user.role],
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/auth/me
 * Returns the authenticated session details for either Training Mode or Election Day Mode.
 */
router.get('/me', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const auth = req.auth!;
    const permissions = ROLE_PERMISSIONS[auth.role];

    if (auth.mode === AUTH_MODES.ELECTION_DAY) {
      res.status(200).json({
        mode: auth.mode,
        role: auth.role,
        puId: auth.puId,
        wardCode: auth.wardCode,
        deviceId: auth.deviceId ?? null,
        permissions,
      });
      return;
    }

    const user = await User.findById(auth.sub);
    if (!user || user.status !== 'ACTIVE') {
      throw new AppError(401, 'SESSION_INVALID', 'User account is no longer active.');
    }

    res.status(200).json({
      mode: auth.mode,
      role: user.role,
      user: user.toJSON(),
      permissions,
    });
  } catch (err) {
    next(err);
  }
});

export default router;

