import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AUTH_MODES, AuthMode, UserRole } from '../constants/roles';

export interface AuthTokenPayload {
  sub: string; // User ID (Training) or ActivationCode ID (Election Day)
  role: UserRole;
  mode: AuthMode;
  email?: string;
  wardCode?: string;
  puId?: string;
  deviceId?: string;
}

export function signTrainingToken(payload: {
  userId: string;
  role: UserRole;
  email: string;
  wardCode?: string;
  puId?: string;
}): string {
  const tokenPayload: AuthTokenPayload = {
    sub: payload.userId,
    role: payload.role,
    mode: AUTH_MODES.TRAINING,
    email: payload.email,
    wardCode: payload.wardCode,
    puId: payload.puId,
  };

  return jwt.sign(tokenPayload, env.JWT_SECRET, {
    expiresIn: env.JWT_TRAINING_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function signElectionDayToken(payload: {
  activationCodeId: string;
  role: UserRole;
  puId: string;
  wardCode: string;
  deviceId?: string;
}): string {
  const tokenPayload: AuthTokenPayload = {
    sub: payload.activationCodeId,
    role: payload.role,
    mode: AUTH_MODES.ELECTION_DAY,
    puId: payload.puId,
    wardCode: payload.wardCode,
    deviceId: payload.deviceId,
  };

  return jwt.sign(tokenPayload, env.JWT_SECRET, {
    expiresIn: env.JWT_ELECTION_DAY_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
}

