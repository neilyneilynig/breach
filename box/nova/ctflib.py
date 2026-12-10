"""CTF flags, derived from the seed. Must match lib/flag.mjs on the host exactly."""
import hashlib
import sys

sys.path.insert(0, '/opt/nova')
from novalib import SEED  # noqa: E402

WORDS = ('nebula', 'quasar', 'photon', 'cobalt', 'cipher', 'vortex', 'helix', 'plasma',
         'onyx', 'zenith', 'falcon', 'glyph', 'raster', 'kernel', 'entropy', 'lumen',
         'phantom', 'cascade', 'drift', 'sable')


def flag(cid):
    h = hashlib.sha256(f'{SEED}:ctf:{cid}'.encode()).hexdigest()
    w = WORDS[int(h[:4], 16) % len(WORDS)]
    return f'BREACH{{{w}_{h[4:16]}}}'


if __name__ == '__main__':
    print(flag(sys.argv[1]))
