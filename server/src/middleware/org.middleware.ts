import type { NextFunction, Request, Response } from 'express';
import { MembershipModel, type StaffRole } from '../models/Membership.model.js';
import { OrganizationModel, type IOrganization } from '../models/Organization.model.js';
import { AppError } from '../utils/errors.js';
import type { RequestWithAuth } from './auth.middleware.js';

export interface RequestWithOrg extends RequestWithAuth {
  org: IOrganization;
}

export async function resolveOrg(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const slug = String(req.params.orgSlug ?? '').toLowerCase();
  const org = await OrganizationModel.findOne({ slug });
  if (!org) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organization not found');
  }
  (req as RequestWithOrg).org = org;
  next();
}

export const orgOf = (req: Request): IOrganization => (req as RequestWithOrg).org;

/** Staff gate. Roles are read from the database on every request, never from the token. */
export function requireMember(...allowed: StaffRole[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const { user, org } = req as RequestWithOrg;
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    const membership = await MembershipModel.findOne({ orgId: org._id, userId: user.id }).lean();
    if (!membership || !allowed.includes(membership.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this resource');
    }
    next();
  };
}
