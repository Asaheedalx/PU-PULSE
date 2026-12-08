import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { Invitation } from '../models/Invitation';
import { ALL_ROLES, ROLES } from '../constants/roles';
import { env } from '../config/env';
import { generateInviteToken, sha256 } from '../utils/crypto';
import { sendInvitationEmail } from '../services/email.service';
import {
  authenticate,
  AuthenticatedRequest,
  requireRoles,
} from '../middleware/auth.middleware';
import { AppError } from '../middleware/error.middleware';

const router = Router();

// All routes in this module are strictly Admin-only
router.use(authenticate, requireRoles(ROLES.ADMIN));

const createInviteSchema = z.object({
  email: z.string().email(),
  fullName: z.string().trim().min(2).max(120).optional(),
  role: z.enum(ALL_ROLES as [string, ...string[]]),
  wardCode: z.string().trim().max(80).optional(),
  assignedPuId: z.string().trim().max(40).optional(),
  expiresInHours: z.coerce.number().positive().max(168).optional(),
});

const updateRoleSchema = z.object({
  role: z.enum(ALL_ROLES as [string, ...string[]]),
  wardCode: z.string().trim().max(80).optional(),
  assignedPuId: z.string().trim().max(40).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

/**
 * POST /api/v1/admin/invites
 * Admin invites a user (RATECH, POLLING_AGENT, SUPERVISOR, or ADMIN) via Brevo email.
 */
router.post('/invites', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = createInviteSchema.parse(req.body);
    const normalizedEmail = parsed.email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      throw new AppError(409, 'USER_EXISTS', 'A user with this email is already registered.');
    }

    // Revoke any previous pending invites for the same email
    await Invitation.updateMany(
      { email: normalizedEmail, acceptedAt: null, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    const rawToken = generateInviteToken();
    const tokenHash = sha256(rawToken);
    const ttlHours = parsed.expiresInHours ?? env.INVITE_EXPIRES_HOURS;
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

    const invitation = await Invitation.create({
      email: normalizedEmail,
      fullName: parsed.fullName,
      role: parsed.role,
      wardCode: parsed.wardCode,
      assignedPuId: parsed.assignedPuId?.toUpperCase(),
      tokenHash,
      invitedBy: req.auth!.sub,
      expiresAt,
    });

    const emailResult = await sendInvitationEmail({
      toEmail: normalizedEmail,
      fullName: parsed.fullName,
      role: parsed.role as (typeof ALL_ROLES)[number],
      wardCode: parsed.wardCode,
      inviteToken: rawToken,
      expiresAt,
    });

    res.status(201).json({
      invitation: invitation.toJSON(),
      emailDelivery: emailResult,
      ...(env.NODE_ENV !== 'production' && emailResult.provider === 'console-fallback'
        ? { devInviteToken: rawToken }
        : {}),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/admin/invites
 * List all invitations with status metadata.
 */
router.get('/invites', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const invites = await Invitation.find()
      .populate('invitedBy', 'fullName email role')
      .sort({ createdAt: -1 })
      .limit(200);

    const now = Date.now();
    const data = invites.map((inv) => {
      let status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED' = 'PENDING';
      if (inv.acceptedAt) status = 'ACCEPTED';
      else if (inv.revokedAt) status = 'REVOKED';
      else if (inv.expiresAt.getTime() <= now) status = 'EXPIRED';

      return { ...inv.toJSON(), status };
    });

    res.status(200).json({ count: data.length, invitations: data });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/v1/admin/invites/:id
 * Revoke a pending invitation.
 */
router.delete('/invites/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const invitation = await Invitation.findById(req.params.id);
    if (!invitation) {
      throw new AppError(404, 'INVITE_NOT_FOUND', 'Invitation not found.');
    }
    if (invitation.acceptedAt) {
      throw new AppError(409, 'INVITE_ALREADY_ACCEPTED', 'Cannot revoke an already accepted invitation.');
    }

    invitation.revokedAt = new Date();
    await invitation.save();

    res.status(200).json({ message: 'Invitation revoked.', invitation: invitation.toJSON() });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/admin/users
 * List registered users with optional role/status filters.
 */
router.get('/users', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.role === 'string' && ALL_ROLES.includes(req.query.role as (typeof ALL_ROLES)[number])) {
      filter.role = req.query.role;
    }
    if (req.query.status === 'ACTIVE' || req.query.status === 'SUSPENDED') {
      filter.status = req.query.status;
    }

    const users = await User.find(filter).sort({ createdAt: -1 }).limit(500);
    res.status(200).json({ count: users.length, users: users.map((u) => u.toJSON()) });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/admin/users/:id/role
 * Update a user's RBAC role and optional ward/PU assignment.
 */
router.patch('/users/:id/role', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = updateRoleSchema.parse(req.body);
    const user = await User.findById(req.params.id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    user.role = parsed.role as (typeof ALL_ROLES)[number];
    if (parsed.wardCode !== undefined) user.wardCode = parsed.wardCode || undefined;
    if (parsed.assignedPuId !== undefined) {
      user.assignedPuId = parsed.assignedPuId ? parsed.assignedPuId.toUpperCase() : undefined;
    }
    await user.save();

    res.status(200).json({ user: user.toJSON() });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/admin/users/:id/status
 * Activate or suspend a user account.
 */
router.patch('/users/:id/status', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { status } = updateStatusSchema.parse(req.body);

    if (req.params.id === req.auth!.sub && status === 'SUSPENDED') {
      throw new AppError(400, 'SELF_SUSPEND_BLOCKED', 'Admins cannot suspend their own account.');
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { status } },
      { new: true }
    );
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    res.status(200).json({ user: user.toJSON() });
  } catch (err) {
    next(err);
  }
});

export default router;

