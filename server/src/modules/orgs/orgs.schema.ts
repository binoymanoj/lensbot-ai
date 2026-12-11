import { z } from 'zod';
import { STAFF_ROLES } from '../../models/Membership.model.js';

const RESERVED_SLUGS = new Set(['test', 'admin', 'api', 'new', 'o', 'login', 'signup', 'lensbot']);

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, 'Use 3-40 lowercase letters, numbers or hyphens')
  .refine((value) => !RESERVED_SLUGS.has(value), 'That address is reserved');

const url = z.union([z.literal(''), z.url({ protocol: /^https?$/ })]);
const list = (max: number, length: number) => z.array(z.string().trim().min(1).max(length)).max(max);

export const orgProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  assistantName: z.string().trim().min(2).max(60).default('LensBot'),
  website: url.default(''),
  docsUrl: url.default(''),
  description: z.string().trim().max(600).default(''),
  topics: list(12, 80).default([]),
  promptStarters: list(4, 120).default([]),
  greetingChips: list(3, 80).default([]),
  recoveryChips: list(3, 80).default([]),
});

export const createOrgSchema = orgProfileSchema.extend({ slug });

// No defaults on update, so omitted fields stay unchanged.
export const updateOrgSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  assistantName: z.string().trim().min(2).max(60).optional(),
  website: url.optional(),
  docsUrl: url.optional(),
  description: z.string().trim().max(600).optional(),
  topics: list(12, 80).optional(),
  promptStarters: list(4, 120).optional(),
  greetingChips: list(3, 80).optional(),
  recoveryChips: list(3, 80).optional(),
});

export const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: z.enum(STAFF_ROLES).exclude(['owner']),
});

export const memberIdParamSchema = z.object({
  userId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid user id'),
});
