import { Router, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ActivationCode } from '../models/ActivationCode';
import { AUTH_MODES, PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '../constants/roles';
import { env } from '../config/env';
import { generateActivationCode, normalizeActivationCode, sha256 } from '../utils/crypto';
import { sendActivationCodeEmail } from '../services/email.service';
import { signElectionDayToken } from '../services/token.service';
import {
  authenticate,
  AuthenticatedRequest,
  requirePermissions,
} from '../middleware/auth.middleware';
import { AppError } from '../middleware/error.middleware';

const router = Router();

const redeemLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many activation attempts. Please wait and try again.',
    },
  },
});

const createActivationCodeSchema = z.object({
  puId: z.string().trim().min(2).max(40),
  wardCode: z.string().trim().min(2).max(80),
  agentLabel: z.string().trim().max(120).optional(),
  recipientEmail: z.string().email().optional(),
  expiresInHours: z.coerce.number().positive().max(168).optional(),
});

const redeemCodeSchema = z.object({
  code: z.string().trim().min(6).max(32),
  deviceId: z.string().trim().max(120).optional(),
});

/**
 * POST /api/v1/activation-codes
 * Admin or Supervisor generates a single-use Election Day activation code mapped to a Polling Unit.
 */
router.post(
  '/',
  authenticate,
  requirePermissions(PERMISSIONS.ACTIVATION_CODES_CREATE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = createActivationCodeSchema.parse(req.body);
      const puId = parsed.puId.toUpperCase();

      // Supervisors with an assigned ward can only issue codes for their own ward
      if (
        req.auth!.role === ROLES.SUPERVISOR &&
        req.auth!.wardCode &&
        req.auth!.wardCode.toLowerCase() !== parsed.wardCode.toLowerCase()
      ) {
        throw new AppError(
          403,
          'WARD_SCOPE_VIOLATION',
          `Supervisors can only issue activation codes for their assigned ward (${req.auth!.wardCode}).`
        );
      }

      const { plainCode, codeHint } = generateActivationCode();
      const codeHash = sha256(normalizeActivationCode(plainCode));
      const ttlHours = parsed.expiresInHours ?? env.ACTIVATION_CODE_EXPIRES_HOURS;
      const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

      const record = await ActivationCode.create({
        codeHash,
        codeHint,
        puId,
        wardCode: parsed.wardCode,
        role: ROLES.POLLING_AGENT,
        agentLabel: parsed.agentLabel,
        createdBy: req.auth!.sub,
        expiresAt,
      });

      let emailDelivery = null;
      if (parsed.recipientEmail) {
        emailDelivery = await sendActivationCodeEmail({
          toEmail: parsed.recipientEmail,
          agentLabel: parsed.agentLabel,
          puId,
          wardCode: parsed.wardCode,
          plainCode,
          expiresAt,
        });
      }

      res.status(201).json({
        activationCode: plainCode, // Shown once to the issuer
        record: record.toJSON(),
        emailDelivery,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/activation-codes
 * Admin or Supervisor lists issued one-time activation codes and their redemption status.
 */
router.get(
  '/',
  authenticate,
  requirePermissions(PERMISSIONS.ACTIVATION_CODES_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = {};

      if (req.auth!.role === ROLES.SUPERVISOR && req.auth!.wardCode) {
        filter.wardCode = req.auth!.wardCode;
      } else if (typeof req.query.wardCode === 'string' && req.query.wardCode.trim()) {
        filter.wardCode = req.query.wardCode.trim();
      }

      if (typeof req.query.puId === 'string' && req.query.puId.trim()) {
        filter.puId = req.query.puId.trim().toUpperCase();
      }

      const records = await ActivationCode.find(filter)
        .populate('createdBy', 'fullName email role')
        .sort({ createdAt: -1 })
        .limit(300);

      const now = Date.now();
      const data = records.map((rec) => {
        let status: 'ACTIVE' | 'USED' | 'REVOKED' | 'EXPIRED' = 'ACTIVE';
        if (rec.usedAt) status = 'USED';
        else if (rec.revokedAt) status = 'REVOKED';
        else if (rec.expiresAt.getTime() <= now) status = 'EXPIRED';

        return { ...rec.toJSON(), status };
      });

      res.status(200).json({ count: data.length, activationCodes: data });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/v1/activation-codes/:id
 * Admin or Supervisor revokes an unused activation code.
 */
router.delete(
  '/:id',
  authenticate,
  requirePermissions(PERMISSIONS.ACTIVATION_CODES_REVOKE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const record = await ActivationCode.findById(req.params.id);
      if (!record) {
        throw new AppError(404, 'CODE_NOT_FOUND', 'Activation code not found.');
      }

      if (
        req.auth!.role === ROLES.SUPERVISOR &&
        req.auth!.wardCode &&
        req.auth!.wardCode.toLowerCase() !== record.wardCode.toLowerCase()
      ) {
        throw new AppError(403, 'WARD_SCOPE_VIOLATION', 'Cannot revoke a code outside your ward.');
      }

      if (record.usedAt) {
        throw new AppError(409, 'CODE_ALREADY_USED', 'Cannot revoke an activation code that has already been used.');
      }

      record.revokedAt = new Date();
      await record.save();

      res.status(200).json({ message: 'Activation code revoked.', record: record.toJSON() });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/activation-codes/redeem
 * Public Election Day endpoint: Polling Agent redeems a one-time code to bind
 * their device to a Polling Unit and receive an Election Day JWT (no password needed).
 */
router.post('/redeem', redeemLimiter, async (req, res: Response, next: NextFunction) => {
  try {
    const { code, deviceId } = redeemCodeSchema.parse(req.body);
    const codeHash = sha256(normalizeActivationCode(code));
    const now = new Date();

    // Atomic single-use claim prevents race conditions / double redemption
    const claimed = await ActivationCode.findOneAndUpdate(
      {
        codeHash,
        usedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          usedAt: now,
          boundDeviceId: deviceId || null,
        },
      },
      { new: true }
    );

    if (!claimed) {
      // Distinguish reason for a clearer field error message
      const existing = await ActivationCode.findOne({ codeHash });
      if (!existing) {
        throw new AppError(400, 'INVALID_CODE', 'Activation code is invalid.');
      }
      if (existing.usedAt) {
        throw new AppError(409, 'CODE_ALREADY_USED', 'This one-time activation code has already been used.');
      }
      if (existing.revokedAt) {
        throw new AppError(400, 'CODE_REVOKED', 'This activation code has been revoked.');
      }
      throw new AppError(400, 'CODE_EXPIRED', 'This activation code has expired.');
    }

    const accessToken = signElectionDayToken({
      activationCodeId: claimed._id.toString(),
      role: claimed.role,
      puId: claimed.puId,
      wardCode: claimed.wardCode,
      deviceId: claimed.boundDeviceId ?? undefined,
    });

    res.status(200).json({
      message: 'Polling Unit mapped and Election Day session activated.',
      accessToken,
      mode: AUTH_MODES.ELECTION_DAY,
      mapping: {
        puId: claimed.puId,
        wardCode: claimed.wardCode,
        role: claimed.role,
        agentLabel: claimed.agentLabel ?? null,
        boundDeviceId: claimed.boundDeviceId ?? null,
        activatedAt: claimed.usedAt,
      },
      permissions: ROLE_PERMISSIONS[claimed.role],
    });
  } catch (err) {
    next(err);
  }
});

export default router;

