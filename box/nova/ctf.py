#!/usr/bin/env python3
"""CTF BAY generator. Runs as root on box boot and builds every challenge in
/home/ctf from the seed. Same seed -> same flags and same artifacts."""
import base64
import hashlib
import os
import pwd
import grp
import random
import shutil
import subprocess
import sys
import zipfile

sys.path.insert(0, '/opt/nova')
from ctflib import flag  # noqa: E402

R = random.Random(hashlib.sha256(open('/root/.breach_seed').read().strip().encode() + b':ctf').digest())
HOME = '/home/ctf'
UID = pwd.getpwnam('ctf').pw_uid
GID = grp.getgrnam('ctf').gr_gid
BUILD = '/tmp/.ctfbuild'


def mkd(path, mode=0o755):
    os.makedirs(path, exist_ok=True)
    os.chown(path, UID, GID)
    os.chmod(path, mode)


def put(path, data, mode=0o644):
    if isinstance(data, str):
        data = data.encode()
    with open(path, 'wb') as f:
        f.write(data)
    os.chown(path, UID, GID)
    os.chmod(path, mode)


def gcc(src_name, out_name, source, extra=()):
    sp = os.path.join(BUILD, src_name)
    op = os.path.join(HOME, 'reversing' if 'rev' in out_name else 'pwn', out_name)
    with open(sp, 'w') as f:
        f.write(source)
    subprocess.run(['gcc', '-O1', '-w', *extra, '-o', op, sp], check=True)
    os.chown(op, UID, GID)
    os.chmod(op, 0o755)


def carr(name, data):
    return f'unsigned char {name}[] = {{{",".join(str(b) for b in data)}}};\nint {name}_n = {len(data)};\n'


# ---------------------------------------------------------------- reset
shutil.rmtree(HOME, ignore_errors=True)
shutil.rmtree('/srv/ctfweb', ignore_errors=True)
mkd(HOME, 0o755)
os.makedirs(BUILD, exist_ok=True)
for d in ('crypto', 'forensics', 'reversing', 'pwn', 'web', 'misc'):
    mkd(f'{HOME}/{d}')

put(f'{HOME}/README', """\
CTF BAY // NOVA-9 salvage archive
=================================
Six categories of recovered data. Each challenge hides a flag shaped like
BREACH{...}. Find it, and paste it into the board to score.

  crypto/      ciphertext to break
  forensics/   files that hide more than they show
  reversing/   binaries to take apart (try: strings, xxd, objdump -d)
  pwn/         programs and services with bugs to exploit
  web/         services on localhost (see web/README)
  misc/        everything else

Everything you need is on this box. No internet, and you don't need it.
Make scratch space with: mktemp -d
""")

# ================================================================ CRYPTO
# crypto-xor (100): single-byte XOR
f = flag('crypto-xor').encode()
k = R.randrange(1, 256)
put(f'{HOME}/crypto/xor_cipher.hex', bytes([b ^ k for b in f]).hex() + '\n')
put(f'{HOME}/crypto/README-xor.txt', 'xor_cipher.hex was XORed byte-by-byte with a single secret byte.\n')

# crypto-rxor (200): repeating-key XOR, 5-byte key
f = flag('crypto-rxor').encode()
key = bytes(R.randrange(0, 256) for _ in range(5))
ct = bytes(b ^ key[i % 5] for i, b in enumerate(f))
put(f'{HOME}/crypto/stream.b64', base64.b64encode(ct).decode() + '\n')
put(f'{HOME}/crypto/README-rxor.txt',
    'stream.b64 is base64 of a repeating-key XOR ciphertext. The key is 5 bytes.\n'
    'You know every flag starts with "BREACH{".\n')


def miller_rabin(n, rounds=24):
    if n < 2:
        return False
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31):
        if n % p == 0:
            return n == p
    d, s = n - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for _ in range(rounds):
        a = R.randrange(2, n - 1)
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = x * x % n
            if x == n - 1:
                break
        else:
            return False
    return True


def prime(bits):
    while True:
        c = R.getrandbits(bits) | (1 << (bits - 1)) | 1
        if miller_rabin(c):
            return c


# crypto-rsa (300): textbook RSA, e=3, m^3 < n (cube-root attack)
f = flag('crypto-rsa').encode()
m = int.from_bytes(f, 'big')
p, q = prime(600), prime(600)
n = p * q
assert m ** 3 < n
c = pow(m, 3, n)
put(f'{HOME}/crypto/rsa.txt', f'n = {n}\ne = 3\nc = {c}\n')
put(f'{HOME}/crypto/README-rsa.txt',
    'Textbook RSA, no padding. The public exponent is small. The message was short.\n')

# ================================================================ FORENSICS
# for-zip (100): flag in the zip archive comment
f = flag('for-zip')
zp = f'{HOME}/forensics/manifest.zip'
with zipfile.ZipFile(zp, 'w') as z:
    z.writestr('cargo-manifest.txt', 'crate 1: coolant\ncrate 2: rations\ncrate 3: [redacted]\n')
    z.comment = f.encode()
os.chown(zp, UID, GID)

# for-carve (200): a zip appended after junk/jpeg header
f = flag('for-carve')
inner = os.path.join(BUILD, 'inner.zip')
with zipfile.ZipFile(inner, 'w') as z:
    z.writestr('recovered.txt', f'recovered payload\n{f}\n')
blob = b'\xff\xd8\xff\xe0\x00\x10JFIF' + bytes(R.randrange(256) for _ in range(4096)) + open(inner, 'rb').read()
put(f'{HOME}/forensics/sensor.dat', blob)
put(f'{HOME}/forensics/README-carve.txt',
    'sensor.dat starts like a photo, but something is hidden after the image data.\n')

# for-stego (300): LSB stego in a P6 PPM
f = (flag('for-stego') + '\0').encode()
W, H = 96, 96
px = bytearray(R.randrange(256) for _ in range(W * H * 3))
bits = ''.join(f'{b:08b}' for b in f)
for i, bit in enumerate(bits):
    px[i] = (px[i] & 0xFE) | int(bit)
put(f'{HOME}/forensics/capture.ppm', f'P6\n{W} {H}\n255\n'.encode() + bytes(px))
put(f'{HOME}/forensics/README-stego.txt',
    'capture.ppm looks like noise. The message is in the least significant bit of each\n'
    'byte of pixel data, most significant bit first, 8 bits per byte, ending at a NUL.\n')

# ================================================================ REVERSING
# rev-pass (100): password in strings, flag XOR'd
f = flag('rev-pass').encode()
code = R.randrange(1000, 10000)
rk = 0x2b
src = f'''#include <stdio.h>
#include <string.h>
const char *service_code = "svc-{code}";
{carr("payload", bytes(b ^ rk for b in f))}
int main(int argc, char **argv) {{
  if (argc < 2 || strcmp(argv[1], service_code) != 0) {{
    puts("NOVA keycheck :: usage: ./keycheck <service-code>");
    puts("access denied");
    return 1;
  }}
  for (int i = 0; i < payload_n; i++) putchar(payload[i] ^ 0x{rk:02x});
  putchar('\\n');
  return 0;
}}
'''
gcc('keycheck.c', 'rev-keycheck', src)
put(f'{HOME}/reversing/README-keycheck.txt',
    'rev-keycheck wants a service code shaped like svc-NNNN. Find it, then run it.\n')

# rev-xor (200): check bytes in a custom ELF section, input XOR 0x3c
f = flag('rev-xor').encode()
xk = 0x3c
enc = bytes(b ^ xk for b in f)
src = f'''#include <stdio.h>
#include <string.h>
__attribute__((section(".flagchk")))
unsigned char chk[] = {{{",".join(str(b) for b in enc)}}};
int chk_n = {len(enc)};
int main(void) {{
  char buf[128];
  printf("passphrase: ");
  if (!fgets(buf, sizeof buf, stdin)) return 1;
  buf[strcspn(buf, "\\r\\n")] = 0;
  if ((int)strlen(buf) != chk_n) {{ puts("WRONG"); return 1; }}
  for (int i = 0; i < chk_n; i++) if ((unsigned char)(buf[i] ^ 0x{xk:02x}) != chk[i]) {{ puts("WRONG"); return 1; }}
  puts("ACCESS GRANTED");
  return 0;
}}
'''
gcc('crackme.c', 'rev-crackme', src)
put(f'{HOME}/reversing/README-crackme.txt',
    'rev-crackme compares your input against bytes stored in a section named .flagchk.\n'
    'Each stored byte is (correct character XOR 0x3c). The passphrase is the flag.\n'
    'Try: objdump -s -j .flagchk rev-crackme\n')

# ================================================================ PWN
# pwn-overflow (300): overflow a buffer into an auth flag; secret XOR'd in a section
f = flag('pwn-overflow').encode()
pk = 0x17
src = f'''#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
__attribute__((section(".secret")))
unsigned char sec[] = {{{",".join(str(b ^ pk) for b in f)}}};
int sec_n = {len(f)};
struct box {{ char buf[32]; volatile long authed; }};
int main(void) {{
  struct box b; b.authed = 0;
  setvbuf(stdout, 0, _IONBF, 0);
  puts("NOVA maintenance console v2");
  printf("access code: ");
  read(0, b.buf, 256);
  if (b.authed) {{
    for (int i = 0; i < sec_n; i++) putchar(sec[i] ^ 0x{pk:02x});
    putchar('\\n');
  }} else puts("access denied.");
  fflush(stdout);
  _exit(0);
}}
'''
gcc('console.c', 'pwn-console', src, extra=('-fno-stack-protector',))
put(f'{HOME}/pwn/README-console.txt',
    'pwn-console reads your access code into a 32-byte buffer with no bounds check.\n'
    'Right after the buffer sits an "authed" flag that starts at 0. Make it nonzero.\n')

# pwn-logic lives in the network service (ctf_web.py); drop a pointer here
put(f'{HOME}/pwn/README-vault.txt',
    'A credit vault service is listening on localhost:9001 (try: nc localhost 9001).\n'
    'It lets you withdraw up to 100 credits. Buying clearance costs 1000. Think about limits.\n')

# ================================================================ WEB
put(f'{HOME}/web/README.txt',
    'Three services share http://localhost:8080 (use curl):\n'
    '  GET /            the lobby. Read it closely.\n'
    '  GET /vault       staff only. Guests are turned away.\n'
    '  GET /read?doc=.. the archive reader. It reads files by name.\n')

# ================================================================ MISC
# misc-encode (100): rot13 -> base32 -> base64
f = flag('misc-encode')
rot = ''.join(chr((ord(c) - 97 + 13) % 26 + 97) if 'a' <= c <= 'z'
              else chr((ord(c) - 65 + 13) % 26 + 65) if 'A' <= c <= 'Z' else c for c in f)
enc = base64.b64encode(base64.b32encode(rot.encode())).decode()
put(f'{HOME}/misc/message.txt', enc + '\n')
put(f'{HOME}/misc/README-encode.txt',
    'message.txt went through three reversible layers: ROT13, then base32, then base64.\n'
    'Peel them off (outermost last-applied first).\n')

# misc-jq (200): one real record among decoys
f = flag('misc-jq')
import json
roles = ['guest', 'crew', 'contractor', 'auditor', 'root']
users = []
real_i = R.randrange(300, 480)
for i in range(500):
    if i == real_i:
        users.append({'id': 1000 + i, 'role': 'root', 'active': True, 'token': f})
    else:
        bad = R.random()
        users.append({'id': 1000 + i,
                      'role': 'root' if bad < 0.1 else R.choice(roles[:-1]),
                      'active': bad > 0.5,
                      'token': None if R.random() < 0.7 else f'tok_{R.randrange(10**8):08d}'})
put(f'{HOME}/misc/users.json', json.dumps({'users': users}, indent=0))
put(f'{HOME}/misc/README-jq.txt',
    'users.json has 500 accounts. Exactly one is an active root with a real token.\n'
    'That token is the flag. jq can find it.\n')

# crypto-affine (200): affine cipher on letters, E(x) = (a*x + b) mod 26
f = flag('crypto-affine')
A_COPRIME = [a for a in range(1, 26) if __import__('math').gcd(a, 26) == 1]
aa = R.choice(A_COPRIME)
bb = R.randrange(26)
def affine(c):
    if 'a' <= c <= 'z':
        return chr((aa * (ord(c) - 97) + bb) % 26 + 97)
    if 'A' <= c <= 'Z':
        return chr((aa * (ord(c) - 65) + bb) % 26 + 65)
    return c
put(f'{HOME}/crypto/affine.txt', ''.join(affine(c) for c in f) + '\n')
put(f'{HOME}/crypto/README-affine.txt',
    'affine.txt uses an affine cipher on letters: E(x) = (a*x + b) mod 26, a coprime with 26.\n'
    'Digits, braces and underscores pass through unchanged. There are only 311 (a,b) pairs.\n')

# for-hexrev (100): an xxd hexdump you reverse with xxd -r
f = flag('for-hexrev')
src = os.path.join(BUILD, 'plain')
with open(src, 'w') as fp:
    fp.write(f'recovered sector\n{f}\n')
dump = subprocess.run(['xxd', src], capture_output=True, check=True).stdout
put(f'{HOME}/forensics/dump.hex', dump)
put(f'{HOME}/forensics/README-hexrev.txt', 'dump.hex is a hex dump. xxd can run in reverse.\n')

# rev-math (300): invertible arithmetic gate, target in a .mathval section
f = flag('rev-gate').encode()
A, B = 1337, 7919
n0 = R.randrange(10 ** 6, 10 ** 9)
magic = n0 * A + B
src = f'''#include <stdio.h>
#include <stdlib.h>
__attribute__((section(".mathval"))) unsigned long magic = {magic}UL;
{carr("enc", bytes(b ^ 0x5c for b in f))}
int main(void) {{
  char line[64];
  printf("enter the unlock code: ");
  if (!fgets(line, sizeof line, stdin)) return 1;
  long n = strtol(line, 0, 10);
  if ((unsigned long)((unsigned long)n * {A}UL + {B}UL) == magic) {{
    for (int i = 0; i < enc_n; i++) putchar(enc[i] ^ 0x5c);
    putchar('\\n');
  }} else puts("wrong code.");
  return 0;
}}
'''
gcc('gate.c', 'rev-gate', src)
put(f'{HOME}/reversing/README-gate.txt',
    'rev-gate unlocks when (code * 1337 + 7919) equals a target stored in the ELF section\n'
    '.mathval (an 8-byte little-endian value). Read it, invert the arithmetic, feed in the code.\n'
    'Try: objdump -s -j .mathval rev-gate\n')

# misc-bf (300): a brainfuck program that prints the flag
f = flag('misc-bf')
prog, cur = [], 0
for ch in f.encode():
    d = ch - cur
    prog.append(('+' if d > 0 else '-') * abs(d))
    prog.append('.')
    cur = ch
put(f'{HOME}/misc/program.bf', ''.join(prog) + '\n')
put(f'{HOME}/misc/README-bf.txt',
    'program.bf is Brainfuck. Run it and it prints the flag. It uses one cell: +/- adjust it,\n'
    '. outputs it. A dozen lines of Python will interpret it.\n')

shutil.rmtree(BUILD, ignore_errors=True)
print('[ctf] challenges generated', flush=True)
