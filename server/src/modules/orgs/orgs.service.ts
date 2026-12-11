import { env } from '../../config/env.js';
import { MembershipModel, type StaffRole } from '../../models/Membership.model.js';
import {
  OrganizationModel,
  type IOrganization,
  type OrgProfile,
} from '../../models/Organization.model.js';
import { UserModel } from '../../models/User.model.js';
import { AppError } from '../../utils/errors.js';

/** Platform operators may create organizations and change model names. Requires a verified email. */
export async function isPlatformOperator(userId: string): Promise<boolean> {
  const user = await UserModel.findById(userId).select('email emailVerified').lean();
  return Boolean(user?.emailVerified && env.ORG_CREATOR_EMAILS_LIST.includes(user.email));
}

export function toPublicOrg(org: IOrganization) {
  const { slug, name, assistantName, website, docsUrl, description, topics } = org;
  const { promptStarters, greetingChips, recoveryChips } = org;
  return {
    slug, name, assistantName, website, docsUrl, description, topics,
    promptStarters, greetingChips, recoveryChips,
  };
}

export async function listOrganizations() {
  return OrganizationModel.find().sort({ name: 1 }).limit(100).select('slug name description -_id').lean();
}

export async function createOrganization(userId: string, input: OrgProfile & { slug: string }) {
  if (!(await isPlatformOperator(userId))) {
    throw new AppError(403, 'ORG_CREATION_RESTRICTED', 'Your account is not approved to create organizations');
  }
  if (await OrganizationModel.exists({ slug: input.slug })) {
    throw new AppError(409, 'SLUG_TAKEN', 'That address is already in use');
  }
  const org = await OrganizationModel.create({ ...input, createdBy: userId });
  await MembershipModel.create({ orgId: org._id, userId, role: 'owner' });
  return org;
}

export async function getMemberRole(org: IOrganization, userId: string): Promise<StaffRole | null> {
  const membership = await MembershipModel.findOne({ orgId: org._id, userId }).lean();
  return membership?.role ?? null;
}

export async function listMembers(org: IOrganization) {
  const members = await MembershipModel.find({ orgId: org._id })
    .populate<{ userId: { _id: unknown; name: string; email: string } | null }>('userId', 'name email')
    .sort({ createdAt: 1 })
    .lean();
  return members.flatMap((m) =>
    m.userId ? [{ userId: String(m.userId._id), name: m.userId.name, email: m.userId.email, role: m.role }] : [],
  );
}

export async function addMember(org: IOrganization, email: string, role: Exclude<StaffRole, 'owner'>) {
  const user = await UserModel.findOne({ email, emailVerified: true }).select('_id').lean();
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'No verified account with that email. Ask them to sign in with Google once.');
  }
  const existing = await MembershipModel.findOne({ orgId: org._id, userId: user._id });
  if (existing?.role === 'owner') {
    throw new AppError(409, 'OWNER_IMMUTABLE', 'The owner role cannot be changed');
  }
  await MembershipModel.updateOne({ orgId: org._id, userId: user._id }, { $set: { role } }, { upsert: true });
}

export async function removeMember(org: IOrganization, userId: string) {
  const result = await MembershipModel.deleteOne({ orgId: org._id, userId, role: { $ne: 'owner' } });
  if (result.deletedCount === 0) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found, or is the owner');
  }
}

/** Atomically counts one AI message against the organization's daily (UTC) allowance. */
export async function consumeDailyMessage(org: IOrganization): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  await OrganizationModel.updateOne(
    { _id: org._id, usageDay: { $ne: today } },
    { $set: { usageDay: today, usageCount: 0 } },
  );
  const result = await OrganizationModel.updateOne(
    { _id: org._id, usageCount: { $lt: env.DAILY_AI_MESSAGES_PER_ORG } },
    { $inc: { usageCount: 1 } },
  );
  if (result.modifiedCount === 0) {
    throw new AppError(429, 'DAILY_LIMIT_REACHED', 'This help desk has reached its daily message limit. Please try again tomorrow.');
  }
}
