import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load root .env first (monorepo root), then fall back to backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BACKEND_PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().min(1).default('http://localhost:8000'),
  CORS_ORIGINS: z.string().optional().default(''),
  CORS_ALLOW_VERCEL_PREVIEWS: z.string().optional().default('true'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_TRAINING_EXPIRES_IN: z.string().default('12h'),
  JWT_ELECTION_DAY_EXPIRES_IN: z.string().default('24h'),
  INVITE_EXPIRES_HOURS: z.coerce.number().positive().default(48),
  ACTIVATION_CODE_EXPIRES_HOURS: z.coerce.number().positive().default(24),
  SEED_ADMIN_NAME: z.string().default('PO-Pulse Admin'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@populse.local'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('Admin@2027!ChangeMe'),
  BREVO_API_KEY: z.string().optional().default(''),
  BREVO_SENDER_EMAIL: z.string().email().default('no-reply@populse.local'),
  BREVO_SENDER_NAME: z.string().default('PO-Pulse Electoral Ops'),
  POPULSE_SMS_SECRET: z.string().default('demo-synthetic-key-not-for-prod'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

