import { z } from 'zod';

export const kbCategoryEnum = z.enum([
  'company',
  'ai_tech',
  'ai_research',
  'marketing_growth',
  'creative_studio',
  'education',
  'clinics_healthcare',
  'geo_seo',
  'careers',
  'faq_support',
]);

const httpUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (val === '') return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'sourceUrl must be a valid http:// or https:// URL' },
  );

export const createKbSchema = z.object({
  title: z.string().trim().min(2).max(180),
  category: kbCategoryEnum.default('company'),
  sourceUrl: httpUrlSchema.optional().default('https://virallens.com'),
  content: z.string().trim().min(20, 'Document content must be at least 20 characters').max(150000),
});

export const updateKbSchema = createKbSchema.partial();

export const kbIdParamSchema = z.object({
  id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid document id'),
});
