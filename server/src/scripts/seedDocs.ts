import { readdirSync, readFileSync } from 'node:fs';
import type { KbCategory } from '../models/KnowledgeDocument.model.js';
import type { OrgProfile } from '../models/Organization.model.js';

export interface SeedKbDoc {
  title: string;
  category: KbCategory;
  sourceUrl: string;
  content: string;
}

export interface SeedOrg {
  profile: OrgProfile & { slug: string };
  docs: SeedKbDoc[];
}

// Resolves to server/seed/ from both src/scripts (tsx) and dist/scripts (built).
const SEED_ROOT = new URL('../../seed/', import.meta.url);

function parseDoc(dir: URL, name: string): SeedKbDoc {
  const raw = readFileSync(new URL(name, dir), 'utf8');
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`Seed document ${name} is missing front matter`);
  const meta = Object.fromEntries(
    match[1]!.split('\n').map((line) => {
      const at = line.indexOf(':');
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
  );
  return {
    title: meta.title!,
    category: meta.category as KbCategory,
    sourceUrl: meta.sourceUrl!,
    content: match[2]!.trim(),
  };
}

/** Each folder in server/seed/ is one organization: organization.json plus markdown documents. */
export function loadSeedOrgs(): SeedOrg[] {
  return readdirSync(SEED_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const dir = new URL(`${entry.name}/`, SEED_ROOT);
      return {
        profile: JSON.parse(readFileSync(new URL('organization.json', dir), 'utf8')) as SeedOrg['profile'],
        docs: readdirSync(dir)
          .filter((name) => name.endsWith('.md') && name !== 'ATTRIBUTION.md')
          .sort()
          .map((name) => parseDoc(dir, name)),
      };
    });
}
