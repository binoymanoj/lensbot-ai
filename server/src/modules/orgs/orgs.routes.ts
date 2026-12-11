import { Router, type Request, type Response } from 'express';
import { requireAuth, type RequestWithAuth } from '../../middleware/auth.middleware.js';
import { orgOf, requireMember } from '../../middleware/org.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { addMemberSchema, createOrgSchema, memberIdParamSchema, updateOrgSchema } from './orgs.schema.js';
import {
  addMember,
  createOrganization,
  getMemberRole,
  listMembers,
  listOrganizations,
  removeMember,
  toPublicOrg,
} from './orgs.service.js';

const userId = (req: Request) => (req as RequestWithAuth).user!.id;

/** `/api/orgs`: the platform-wide directory. */
export const orgsRouter = Router();

orgsRouter.get('/', async (_req: Request, res: Response) => {
  res.json({ organizations: await listOrganizations() });
});

orgsRouter.post('/', requireAuth, validateRequest({ body: createOrgSchema }), async (req: Request, res: Response) => {
  const org = await createOrganization(userId(req), req.body);
  res.status(201).json({ organization: toPublicOrg(org) });
});

/** Mounted on `/api/o/:orgSlug`. */
export const orgProfileRouter = Router({ mergeParams: true });

orgProfileRouter.get('/', (req: Request, res: Response) => {
  res.json({ organization: toPublicOrg(orgOf(req)) });
});

orgProfileRouter.get('/me', requireAuth, async (req: Request, res: Response) => {
  res.json({ role: await getMemberRole(orgOf(req), userId(req)) });
});

/** Mounted on `/api/o/:orgSlug/admin`. */
export const orgAdminRouter = Router({ mergeParams: true });
const manage = [requireAuth, requireMember('owner', 'admin')] as const;

orgAdminRouter.put('/settings', ...manage, validateRequest({ body: updateOrgSchema }), async (req: Request, res: Response) => {
  const org = orgOf(req);
  org.set(req.body);
  await org.save();
  res.json({ organization: toPublicOrg(org) });
});

orgAdminRouter.get('/members', ...manage, async (req: Request, res: Response) => {
  res.json({ members: await listMembers(orgOf(req)) });
});

orgAdminRouter.post('/members', ...manage, validateRequest({ body: addMemberSchema }), async (req: Request, res: Response) => {
  await addMember(orgOf(req), req.body.email, req.body.role);
  res.status(201).json({ members: await listMembers(orgOf(req)) });
});

orgAdminRouter.delete('/members/:userId', ...manage, validateRequest({ params: memberIdParamSchema }), async (req: Request, res: Response) => {
  await removeMember(orgOf(req), String(req.params.userId));
  res.json({ members: await listMembers(orgOf(req)) });
});
