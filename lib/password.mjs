// Must match box/nova/novalib.py pw() exactly.
import { createHash } from 'node:crypto';

export const password = (seed, n) =>
  createHash('sha256').update(`${seed}:lvl${n}`).digest('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
