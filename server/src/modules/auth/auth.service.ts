import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { ConversationModel } from '../../models/Conversation.model.js';
import { RefreshTokenModel } from '../../models/RefreshToken.model.js';
import { TicketModel } from '../../models/Ticket.model.js';
import { UserModel, type IUser, type UserRole } from '../../models/User.model.js';
import { randomId, sha256 } from '../../utils/crypto.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKxGhu5fQ5mU6xE5aW5P7qI2H8vL2F1rZ7c2G';

interface RefreshPayload {
  sub: string;
  jti: string;
  familyId: string;
  type: 'refresh';
}

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface TokenPairResult {
  user: AuthUserDto;
  accessToken: string;
  refreshToken: string;
}

function toUserDto(user: IUser): AuthUserDto {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function signAccessToken(userId: string, role: UserRole): string {
  return jwt.sign({ sub: userId, role, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

function signRefreshToken(userId: string, jti: string, familyId: string): string {
  return jwt.sign({ sub: userId, jti, familyId, type: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

async function issueSessionTokens(
  user: IUser,
  meta: { userAgent: string; ip: string },
  existingFamilyId?: string,
): Promise<TokenPairResult> {
  const userId = String(user._id);
  const familyId = existingFamilyId ?? randomId(16);
  const jti = randomId(16);

  const accessToken = signAccessToken(userId, user.role);
  const refreshToken = signRefreshToken(userId, jti, familyId);

  await RefreshTokenModel.create({
    userId: user._id,
    tokenHash: sha256(refreshToken),
    familyId,
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    userAgent: meta.userAgent,
    ip: meta.ip,
  });

  return {
    user: toUserDto(user),
    accessToken,
    refreshToken,
  };
}

export async function signupUser(
  input: { name: string; email: string; password: string; guestSessionId?: string },
  meta: { userAgent: string; ip: string },
): Promise<TokenPairResult> {
  const existing = await UserModel.findOne({ email: input.email });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  const user = await UserModel.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: 'customer',
    lastLoginAt: new Date(),
  });

  if (input.guestSessionId) {
    await claimGuestConversations(String(user._id), input.guestSessionId);
  }

  return issueSessionTokens(user, meta);
}

export async function loginUser(
  input: { email: string; password: string; guestSessionId?: string },
  meta: { userAgent: string; ip: string },
): Promise<TokenPairResult> {
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');
  if (!user) {
    // Perform dummy bcrypt compare to mitigate email enumeration timing side-channels
    await bcrypt.compare(input.password, DUMMY_BCRYPT_HASH);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      `Account temporarily locked due to failed logins. Try again in ${minutesLeft} minute(s).`,
    );
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    const updated = await UserModel.findOneAndUpdate(
      { _id: user._id },
      { $inc: { failedLoginAttempts: 1 } },
      { new: true },
    );
    if (updated && updated.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      await UserModel.updateOne(
        { _id: user._id },
        { $set: { lockUntil: new Date(Date.now() + LOCK_DURATION_MS) } },
      );
    }
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  await UserModel.updateOne(
    { _id: user._id },
    { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() } },
  );

  if (input.guestSessionId) {
    await claimGuestConversations(String(user._id), input.guestSessionId);
  }

  return issueSessionTokens(user, meta);
}

export async function rotateRefreshToken(
  rawRefreshToken: string | undefined,
  meta: { userAgent: string; ip: string },
): Promise<TokenPairResult> {
  if (!rawRefreshToken) {
    throw new AppError(401, 'REFRESH_MISSING', 'Refresh token cookie is missing');
  }

  let decoded: RefreshPayload;
  try {
    decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET) as RefreshPayload;
  } catch {
    throw new AppError(401, 'REFRESH_INVALID', 'Refresh token is invalid or expired');
  }

  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.familyId) {
    throw new AppError(401, 'REFRESH_INVALID', 'Malformed refresh token');
  }

  const tokenHash = sha256(rawRefreshToken);
  const stored = await RefreshTokenModel.findOne({ tokenHash });

  if (!stored) {
    throw new AppError(401, 'REFRESH_NOT_FOUND', 'Refresh session not found');
  }

  // Replay / reuse detection: revoke the entire token family immediately
  if (stored.revokedAt) {
    logger.warn({ userId: decoded.sub, familyId: stored.familyId }, 'Refresh token reuse detected');
    await RefreshTokenModel.updateMany(
      { familyId: stored.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    throw new AppError(401, 'REFRESH_REUSED', 'Session compromised. Please log in again.');
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    throw new AppError(401, 'REFRESH_EXPIRED', 'Refresh session expired');
  }

  const user = await UserModel.findById(decoded.sub);
  if (!user) {
    throw new AppError(401, 'USER_NOT_FOUND', 'User no longer exists');
  }

  const nextTokens = await issueSessionTokens(user, meta, stored.familyId);
  await RefreshTokenModel.updateOne(
    { _id: stored._id },
    { $set: { revokedAt: new Date(), replacedByHash: sha256(nextTokens.refreshToken) } },
  );

  return nextTokens;
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = sha256(rawRefreshToken);
  const stored = await RefreshTokenModel.findOne({ tokenHash });
  if (!stored) return;

  await RefreshTokenModel.updateMany(
    { familyId: stored.familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function getUserProfile(userId: string): Promise<AuthUserDto> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return toUserDto(user);
}

export async function claimGuestConversations(
  userId: string,
  guestSessionId: string,
): Promise<{ claimedConversations: number }> {
  const convResult = await ConversationModel.updateMany(
    { guestSessionId, userId: null },
    { $set: { userId, guestSessionId: null } },
  );
  await TicketModel.updateMany(
    { guestSessionId, userId: null },
    { $set: { userId, guestSessionId: null } },
  );
  return { claimedConversations: convResult.modifiedCount };
}
