import { Router, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { PollingUnitModel } from '../models/PollingUnit';
import { SmsAlertModel } from '../models/SmsAlert';
import { PERMISSIONS } from '../constants/roles';
import {
  classifyIncident,
  runAnomalyExplainer,
  runLogisticsRiskModel,
  verifyAndDecodeSms,
} from '../services/track2.service';
import {
  authenticate,
  AuthenticatedRequest,
  requirePermissions,
} from '../middleware/auth.middleware';
import { AppError } from '../middleware/error.middleware';

const router = Router();

const triageSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  pu_id: z.string().trim().max(40).optional(),
});

const smsIngestSchema = z.object({
  sms: z.string().trim().min(5).max(320),
});

/**
 * GET /api/v1/polling-units
 * Non-PII Polling Unit directory (public for offline PWA pre-caching).
 */
router.get('/polling-units', async (_req, res: Response, next: NextFunction) => {
  try {
    const units = await PollingUnitModel.find().select('-_id -__v').lean();
    res.status(200).json({ count: units.length, units });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/triage
 * Online incident triage for authenticated Polling Agents (Election Day or Training) and Admins.
 */
router.post(
  '/triage',
  authenticate,
  requirePermissions(PERMISSIONS.FIELD_OPERATIONS),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { text, pu_id } = triageSchema.parse(req.body);
      const effectivePuId = (pu_id || req.auth?.puId || '').toUpperCase();
      const puContext = effectivePuId
        ? await PollingUnitModel.findOne({ pu_id: effectivePuId }).select('-_id -__v').lean()
        : null;

      const result = classifyIncident(text, puContext);

      res.status(200).json({
        id: `inc_${crypto.randomBytes(4).toString('hex')}`,
        label: result.label,
        confidence: result.confidence,
        explanation: result.explanation,
        human_review_required: true,
        routing: {
          channel: result.channel,
          severity: result.severity,
          issue_code: result.issue_code,
          sms_payload: result.sms_payload,
          sms_length: result.sms_payload.length,
          benign_explanations: result.benign_explanations,
          pu_context: puContext,
        },
        timestamp_utc: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/sms/ingest
 * Verifies an HMAC-SHA256 2G SMS escalation packet and persists it in MongoDB.
 */
router.post(
  '/sms/ingest',
  authenticate,
  requirePermissions(PERMISSIONS.WARD_DASHBOARD_VIEW),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { sms } = smsIngestSchema.parse(req.body);
      const result = await verifyAndDecodeSms(sms);
      if (!result.valid) {
        res.status(400).json(result);
        return;
      }

      const saved = await SmsAlertModel.create({
        pu_id: result.decoded.pu_id,
        ward: result.decoded.ward,
        channel: result.decoded.channel,
        severity: result.decoded.severity,
        issue_code: result.decoded.issue_code,
        issue_title: result.decoded.issue_title,
        raw_sms: result.decoded.raw_sms,
        hmac_sig: result.decoded.hmac_sig,
        ack_sms_reply: result.decoded.ack_sms_reply,
        status: 'OPEN',
        ingestedBy: req.auth?.mode === 'TRAINING' ? req.auth.sub : null,
      });

      res.status(200).json({
        valid: true,
        decoded: {
          ...result.decoded,
          id: saved._id.toString(),
          status: saved.status,
          createdAt: saved.createdAt,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/sms/alerts
 * Lists persisted verified SMS alerts for Ward Command Dashboard.
 */
router.get(
  '/sms/alerts',
  authenticate,
  requirePermissions(PERMISSIONS.WARD_DASHBOARD_VIEW),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const alerts = await SmsAlertModel.find().sort({ createdAt: -1 }).limit(200);
      res.status(200).json({ count: alerts.length, alerts: alerts.map((a) => a.toJSON()) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/v1/sms/alerts/:id/dispatch
 * Marks an SMS alert as DISPATCHED.
 */
router.patch(
  '/sms/alerts/:id/dispatch',
  authenticate,
  requirePermissions(PERMISSIONS.WARD_DASHBOARD_VIEW),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const alert = await SmsAlertModel.findByIdAndUpdate(
        req.params.id,
        { $set: { status: 'DISPATCHED', dispatchedAt: new Date() } },
        { new: true }
      );
      if (!alert) {
        throw new AppError(404, 'ALERT_NOT_FOUND', 'SMS alert not found.');
      }
      res.status(200).json({ alert: alert.toJSON() });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/logistics/predict
 * Track 2C Logistics delay risk model powered by MongoDB records.
 */
router.get(
  '/logistics/predict',
  authenticate,
  requirePermissions(PERMISSIONS.WARD_DASHBOARD_VIEW),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const predictions = await runLogisticsRiskModel();
      const highRiskCount = predictions.filter((p) => p.label === 'high_delay_risk').length;
      res.status(200).json({
        total_deliveries: predictions.length,
        high_delay_risk_count: highRiskCount,
        human_review_required: true,
        predictions,
        timestamp_utc: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/anomalies/explain
 * Track 2D Anomaly explainer powered by MongoDB records.
 */
router.get(
  '/anomalies/explain',
  authenticate,
  requirePermissions(PERMISSIONS.WARD_DASHBOARD_VIEW),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const report = await runAnomalyExplainer();
      res.status(200).json({
        ...report,
        disclaimer:
          'Advisory flags for human review only. Does not declare results or allege fraud.',
        timestamp_utc: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

