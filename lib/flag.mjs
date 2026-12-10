// CTF flag derivation. Must match box/nova/ctflib.py exactly.
import { createHash } from 'node:crypto';

const WORDS = ['nebula', 'quasar', 'photon', 'cobalt', 'cipher', 'vortex', 'helix', 'plasma',
  'onyx', 'zenith', 'falcon', 'glyph', 'raster', 'kernel', 'entropy', 'lumen',
  'phantom', 'cascade', 'drift', 'sable'];

export const flag = (seed, id) => {
  const h = createHash('sha256').update(`${seed}:ctf:${id}`).digest('hex');
  return `BREACH{${WORDS[parseInt(h.slice(0, 4), 16) % WORDS.length]}_${h.slice(4, 16)}}`;
};
