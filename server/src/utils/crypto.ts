import crypto from 'node:crypto';

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function randomId(bytes = 16): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function uuidToQdrantPointId(docId: string, chunkIndex: number): string {
  const hash = sha256(`${docId}:${chunkIndex}`);
  // Format first 32 hex chars as standard UUID v4-like string for Qdrant
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}
