import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { User } from '../models/User';
import { RefreshToken } from '../models/RefreshToken';
import { UnauthorizedError, NotFoundError } from '@pos/shared';
import type { AuthPayload, UserRole } from '@pos/shared';

const SALT_ROUNDS = 12;
const JWT_SECRET = process.env.JWT_SECRET ?? 'dev_secret_change_me';
const ACCESS_EXPIRES_IN = (process.env.JWT_EXPIRES_IN ?? '15m') as jwt.SignOptions['expiresIn'];
const REFRESH_EXPIRES_DAYS = 7;

export async function loginUser(params: {
  email: string;
  password: string;
  tenantId?: string;
  deviceId?: string;
  deviceName?: string;
}) {
  const query: Record<string, unknown> = {
    email: params.email.toLowerCase(),
    isActive: true,
  };
  if (params.tenantId) query.tenantId = params.tenantId;

  const user = await User.findOne(query).select('+passwordHash');
  if (!user) throw new UnauthorizedError('Invalid credentials');

  const valid = await bcrypt.compare(params.password, user.passwordHash);
  if (!valid) throw new UnauthorizedError('Invalid credentials');

  await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    tenantId: user.tenantId,
    role: user.role,
    branchIds: user.branchIds,
  });

  const decoded = jwt.decode(accessToken) as { exp?: number } | null;
  const expiresIn = decoded?.exp ? decoded.exp - Math.floor(Date.now() / 1000) : 900;

  const refreshToken = await createRefreshToken({
    userId: user._id.toString(),
    tenantId: user.tenantId,
    deviceId: params.deviceId,
    deviceName: params.deviceName,
  });

  return {
    accessToken,
    refreshToken: refreshToken.token,
    expiresIn,
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
      branchIds: user.branchIds,
    },
  };
}

export async function refreshAccessToken(token: string) {
  const stored = await RefreshToken.findOne({
    token,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });
  if (!stored) throw new UnauthorizedError('Invalid or expired refresh token');

  const user = await User.findById(stored.userId);
  if (!user || !user.isActive) throw new UnauthorizedError('User not found or inactive');

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    tenantId: user.tenantId,
    role: user.role,
    branchIds: user.branchIds,
  });

  return { accessToken };
}

export async function revokeRefreshToken(token: string): Promise<void> {
  await RefreshToken.updateOne(
    { token },
    { isRevoked: true, revokedAt: new Date() },
  );
}

export async function verifyAccessToken(token: string): Promise<AuthPayload> {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthPayload;
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function createUser(params: {
  tenantId: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  branchIds?: string[];
}) {
  const passwordHash = await hashPassword(params.password);
  return User.create({
    tenantId: params.tenantId,
    email: params.email.toLowerCase(),
    passwordHash,
    name: params.name,
    role: params.role,
    branchIds: params.branchIds ?? [],
  });
}

export async function getUserById(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError('User', userId);
  return user;
}

export async function listUsers(tenantId: string) {
  return User.find({ tenantId, isActive: true }).sort({ name: 1 });
}

function signAccessToken(payload: Omit<AuthPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES_IN });
}

async function createRefreshToken(params: {
  userId: string;
  tenantId: string;
  deviceId?: string;
  deviceName?: string;
}) {
  const token = randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  if (params.deviceId) {
    await RefreshToken.updateMany(
      { userId: params.userId, deviceId: params.deviceId, isRevoked: false },
      { isRevoked: true, revokedAt: new Date() },
    );
  }

  return RefreshToken.create({
    userId: params.userId,
    tenantId: params.tenantId,
    token,
    deviceId: params.deviceId,
    deviceName: params.deviceName,
    expiresAt,
  });
}
