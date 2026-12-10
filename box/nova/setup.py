#!/usr/bin/env python3
"""NOVA-9 level generator. Runs as root on every container start and rebuilds
every level from the seed (same seed -> same passwords and same puzzles)."""
import bz2
import grp
import gzip
import hashlib
import io
import lzma
import os
import pwd
import random
import shutil
import string
import subprocess
import sys
import tarfile
import tempfile

sys.path.insert(0, '/opt/nova')
from novalib import LAST, SEED, pw  # noqa: E402

os.umask(0o022)
R = random.Random(hashlib.sha256(f'{SEED}:world'.encode()).digest())
ALNUM = string.ascii_letters + string.digits
REAL = {pw(i) for i in range(LAST + 1)}
WORDS = ('orbit relay vector cipher lattice drift beacon static payload ion carrier '
         'uplink vault sector ghost signal flux telemetry array hull reactor coolant '
         'protocol shard echo nominal cascade breach operator archive spool daemon '
         'kernel buffer checksum offset quorum shadow parity transit').split()


def fake():
    while True:
        s = ''.join(R.choice(ALNUM) for _ in range(32))
        if s not in REAL:
            return s


def hexid(n=6):
    return ''.join(R.choice('0123456789abcdef') for _ in range(n))


def uid(name):
    return pwd.getpwnam(name).pw_uid


def gid(name):
    return grp.getgrnam(name).gr_gid


def mkd(path, owner='root', group='root', mode=0o755):
    os.makedirs(path, exist_ok=True)
    os.chown(path, uid(owner), gid(group))
    os.chmod(path, mode)


def put(path, data, owner='root', group='root', mode=0o640):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if isinstance(data, str):
        data = data.encode()
    with open(path, 'wb') as f:
        f.write(data)
    os.chown(path, uid(owner), gid(group))  # chown before chmod: chown clears setuid
    os.chmod(path, mode)


def cp(src, dst, owner, group, mode):
    shutil.copyfile(src, dst)
    os.chown(dst, uid(owner), gid(group))
    os.chmod(dst, mode)


def H(n):
    return f'/home/lvl{n}'


def L(n):
    return f'lvl{n}'


def prose(size, first=''):
    """ASCII text of exactly `size` bytes, ending in a newline."""
    s = first
    while len(s) < size:
        s += ' '.join(R.choice(WORDS) for _ in range(R.randint(5, 11))) + '\n'
    return s[:size - 1] + '\n'


def tar_one(name, data):
    bio = io.BytesIO()
    with tarfile.open(fileobj=bio, mode='w', format=tarfile.GNU_FORMAT) as t:
        ti = tarfile.TarInfo(name)
        ti.size, ti.mtime, ti.mode = len(data), 2508566400, 0o644
        t.addfile(ti, io.BytesIO(data))
    return bio.getvalue()


# ---------------------------------------------------------------- reset
for d in ('/var/lib/nova', '/var/cache/nova', '/opt/aurelian', '/usr/share/nova/lang',
          '/srv/git', '/var/spool/nova', '/etc/breach_pass', '/etc/nova'):
    shutil.rmtree(d, ignore_errors=True)
for n in range(LAST + 1):
    shutil.rmtree(H(n), ignore_errors=True)
    mkd(H(n))
for f in os.listdir('/etc/cron.d'):
    if f.startswith('nova-'):
        os.unlink(f'/etc/cron.d/{f}')

mkd('/etc/breach_pass')
for n in range(LAST + 1):
    put(f'/etc/breach_pass/lvl{n}', pw(n) + '\n', L(n), L(n), 0o440)
subprocess.run(['chpasswd'], input=''.join(f'lvl{n}:{pw(n)}\n' for n in range(LAST + 1)).encode(), check=True)
mkd('/var/lib/nova')

# ---------------------------------------------------------------- 0 handshake
put(f'{H(0)}/README', f"""\
NOVA-9 // AURELIAN ORBITAL DATA VAULT
=====================================
status ....... derelict (since 2049-10-31)
crew ......... none
security ..... 30 rings, one account per ring

You got in through a maintenance port somebody forgot to close.
Every ring has its own account: lvl0, lvl1, lvl2 ... lvl30.
Each account can find the password for the next one. Find it, breach
the next ring, repeat. The vault core sits behind ring 30.

Need a place to write files? Your home directory is read-only.
Make yourself a private scratch dir with:   mktemp -d

lvl1 password: {pw(1)}
""", 'root', L(0))

# ---------------------------------------------------------------- 1 dash
put(f'{H(1)}/--help', pw(2) + '\n', 'root', L(1))

# ---------------------------------------------------------------- 2 quoting
put(f"{H(2)}/the key is in here (don't tell anyone).txt", pw(3) + '\n', 'root', L(2))

# ---------------------------------------------------------------- 3 hidden
mkd(f'{H(3)}/archive', 'root', L(3), 0o750)
put(f'{H(3)}/archive/notes.txt', 'nothing in here. definitely nothing hidden. -- ops\n', 'root', L(3))
mkd(f'{H(3)}/archive/...', 'root', L(3), 0o750)
put(f'{H(3)}/archive/.../.shadow_key', pw(4) + '\n', 'root', L(3))

# ---------------------------------------------------------------- 4 file types
mkd(f'{H(4)}/dump', 'root', L(4), 0o750)
real = R.randrange(20)
for i in range(20):
    data = (pw(5) + '\n').encode() if i == real else b'\x00\x01\xfe' + R.randbytes(R.randint(40, 120))
    put(f'{H(4)}/dump/chunk_{i:02d}', data, 'root', L(4))

# ---------------------------------------------------------------- 5 needle (find by properties)
sectors = f'{H(5)}/sectors'
mkd(sectors, 'root', L(5), 0o750)
special = {}  # (sector, slot) -> kind
slots = R.sample([(s, j) for s in range(20) for j in range(12)], 5)
for kind, slot in zip(('target', 'exec', 'exec', 'bin', 'bin'), slots):
    special[slot] = kind
for s in range(20):
    d = f'{sectors}/sector-{s:02d}'
    mkd(d, 'root', L(5), 0o750)
    for j in range(12):
        name = ('.' if R.random() < 0.2 else '') + 'blk-' + hexid(4)
        kind = special.get((s, j))
        if kind == 'target':
            put(f'{d}/{name}', prose(1337, f'KEY: {pw(6)}\n'), 'root', L(5), 0o640)
        elif kind == 'exec':
            put(f'{d}/{name}', prose(1337, f'KEY: {fake()}\n'), 'root', L(5), 0o750)
        elif kind == 'bin':
            put(f'{d}/{name}', b'\x7f\x00' + R.randbytes(1335), 'root', L(5), 0o640)
        elif R.random() < 0.55:
            size = R.choice([n for n in range(300, 3000) if n != 1337])
            put(f'{d}/{name}', prose(size, f'KEY: {fake()}\n'), 'root', L(5), R.choice((0o640, 0o640, 0o750)))
        else:
            put(f'{d}/{name}', R.randbytes(R.randint(200, 3000)), 'root', L(5), R.choice((0o640, 0o750)))

# ---------------------------------------------------------------- 6 ghost (find across the system)
def ghostfile(path, group, size, key):
    body = f'LVL7={key}\n'
    body = body + ' ' * (size - len(body)) if size > len(body) else body[:size]
    put(path, body, 'ghost', group, 0o640)


for d in ('/var/cache/nova/thumbs', '/opt/aurelian/legacy/bin', '/usr/share/nova/lang/kr',
          '/usr/share/nova/lang/de/.old', '/var/lib/nova/ghost', '/etc/nova/keys.d'):
    mkd(d)
ghostfile('/usr/share/nova/lang/kr/.LC_DATA', L(6), 38, pw(7))           # the real one: 38 bytes
ghostfile('/var/cache/nova/thumbs/a91f.idx', L(6), 64, fake())
ghostfile('/var/cache/nova/thumbs/b0c3.idx', L(6), 37, fake())
ghostfile('/opt/aurelian/legacy/bin/.ghostkey', L(5), 38, fake())
ghostfile('/opt/aurelian/legacy/ghost.cfg', L(7), 38, fake())
ghostfile('/usr/share/nova/lang/de/.old/LC_DATA', L(6), 40, fake())
ghostfile('/var/lib/nova/ghost/session', L(4), 38, fake())
ghostfile('/etc/nova/keys.d/ghost.pub', L(6), 120, fake())
put('/etc/nova/keys.d/root.key', f'LVL7={fake()}\n', 'root', L(6), 0o640)

# ---------------------------------------------------------------- 7 dead links
links = f'{H(7)}/links'
mkd(links, 'root', L(7), 0o750)
mkd('/var/lib/nova/relay')
targets = ['missing'] * 188 + ['live'] + ['locked'] * 6 + ['dir'] * 5
R.shuffle(targets)
for i, kind in enumerate(targets):
    t = f'/var/lib/nova/relay/{hexid(8)}.key'
    if kind == 'live':
        put(t, pw(8) + '\n', 'root', L(7), 0o640)
    elif kind == 'locked':
        put(t, fake() + '\n', 'root', 'root', 0o600)
    elif kind == 'dir':
        mkd(t)
    os.symlink(t, f'{links}/node-{i:03d}')

# ---------------------------------------------------------------- 8 haystack (grep)
calls = ('KESTREL OSPREY HARRIER MERLIN SHRIKE CORMORANT PLOVER HERON CONDOR PETREL '
         'GANNET SWIFT RAVEN CURLEW BITTERN LAPWING FALCON EGRET ROOK WAGTAIL '
         'NIGHTHAWK JACKDAW SKUA TERN DUNLIN AVOCET GREBE ORIOLE STARLING KITE').split()
lines = []
for i in range(40000):
    lines.append((R.randrange(10 ** 9), R.choice(calls), fake()))
lines.append((R.randrange(10 ** 9), 'NIGHTJAR', pw(9)))
lines.sort()
out = []
for t, call, tok in lines:
    mo, dd, hh, mi, ss = 1 + t % 12, 1 + t // 12 % 28, t // 400 % 24, t // 9 % 60, t // 7 % 60
    out.append(f'2049-{mo:02d}-{dd:02d}T{hh:02d}:{mi:02d}:{ss:02d}Z ch-{t % 64:02d} {call:<10} {tok}\n')
put(f'{H(8)}/intercepts.log', ''.join(out), 'root', L(8))

# ---------------------------------------------------------------- 9 singular (sort | uniq)
keys = [pw(10)]
for _ in range(250):
    keys += [fake()] * R.randint(2, 8)
R.shuffle(keys)
put(f'{H(9)}/keys.txt', '\n'.join(keys) + '\n', 'root', L(9))

# ---------------------------------------------------------------- 10 core dump (strings)
blob = bytearray(R.randbytes(24576))
plants = ['>>>> core dumped', '>>>> nope', '>>>> keep digging', f'>>>> {pw(11)}', '>>>> almost',
          'libnova.so.3', 'segfault at 0x00007f3a9c', 'GLIBC_2.34', 'uplink_handshake', '>>>> not here']
for i, s in enumerate(plants):
    pos = 600 + i * 2300 + R.randrange(1200)
    chunk = b'\x00' + s.encode() + b'\x00'
    blob[pos:pos + len(chunk)] = chunk
put(f'{H(10)}/core.dump', bytes(blob), 'root', L(10))

# ---------------------------------------------------------------- 11 base64
msg = (f'INCOMING TRANSMISSION // RELAY 7\n'
       f'if you can read this, the encoding was not encryption.\n'
       f'lvl12 password: {pw(12)}\n')
import base64  # noqa: E402
b64 = base64.encodebytes(msg.encode()).decode()
put(f'{H(11)}/transmission.b64', b64, 'root', L(11))


# ---------------------------------------------------------------- 12 shift cipher (tr)
def rot(s, k):
    out = []
    for c in s:
        if 'a' <= c <= 'z':
            out.append(chr((ord(c) - 97 + k) % 26 + 97))
        elif 'A' <= c <= 'Z':
            out.append(chr((ord(c) - 65 + k) % 26 + 65))
        else:
            out.append(c)
    return ''.join(out)


plain = (f'Station log, ring twelve.\n'
         f'Somebody thought shifting every letter seven places was security.\n'
         f'The password for lvl13 is {pw(13)}\n')
put(f'{H(12)}/cipher.txt', rot(plain, 7), 'root', L(12))

# ---------------------------------------------------------------- 13 byte offset
sig = bytearray(R.randbytes(1048576))
sig[777777:777777 + 32] = pw(14).encode()
put(f'{H(13)}/signal.bin', bytes(sig), 'root', L(13))

# ---------------------------------------------------------------- 14 personnel (awk)
first = ('Mara Ilya Teo Nadia Ruben Sana Oskar Leda Femi Ines Kofi Yara Bram Ione Cato '
         'Dara Eitan Juno Kai Lior Mika Noor Pax Rhea Sol Tamsin Uma Vik Wren Zev').split()
last = ('Okafor Lindqvist Haddad Moreau Tanaka Novak Achebe Varga Castillo Brandt Osei '
        'Kowalski Ferreira Nakamura Petrov Sorensen Abara Quint Delacroix Mbeki').split()
depts = ['ORBITAL OPS', 'OMEGA WING', 'LOGISTICS', 'R&D', 'SECURITY', 'HYDROPONICS', 'COMMS', 'MEDICAL']
clears = ['ALPHA', 'BETA', 'GAMMA', 'DELTA', 'OMEGA']
stats = ['ACTIVE', 'INACTIVE', 'REVOKED', 'SUSPENDED', 'DECEASED']
rows = []
for i in range(3000):
    c = R.choices(clears, weights=(30, 25, 20, 15, 4))[0]
    s = R.choice(stats)
    if c == 'OMEGA' and s == 'ACTIVE':
        s = R.choice(['INACTIVE', 'REVOKED', 'SUSPENDED'])
    rows.append([R.choice(first) + ' ' + R.choice(last), R.choice(depts), c, s, fake()])
rows.insert(R.randrange(len(rows)), [R.choice(first) + ' ' + R.choice(last), R.choice(depts), 'OMEGA', 'ACTIVE', pw(15)])
csv = 'id,name,dept,clearance,status,badge_token\n' + ''.join(
    f'{1000 + i},{r[0]},{r[1]},{r[2]},{r[3]},{r[4]}\n' for i, r in enumerate(rows))
put(f'{H(14)}/personnel.csv', csv, 'root', L(14))

# ---------------------------------------------------------------- 15 matryoshka
x = tar_one('key.txt', f'lvl16 password: {pw(16)}\n'.encode())
x = gzip.compress(x, mtime=0)
x = bz2.compress(x)
x = tar_one('blob.bin', x)
x = lzma.compress(x)
x = gzip.compress(x, mtime=0)
x = bz2.compress(x)
put(f'{H(15)}/payload.hex', subprocess.run(['xxd'], input=x, capture_output=True, check=True).stdout, 'root', L(15))

# ---------------------------------------------------------------- 16 ssh key
with tempfile.TemporaryDirectory() as td:
    subprocess.run(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-C', 'lvl17@nova9', '-f', f'{td}/k'], check=True)
    put(f'{H(16)}/lvl17.key', open(f'{td}/k').read(), 'root', L(16), 0o640)
    mkd(f'{H(17)}/.ssh')
    put(f'{H(17)}/.ssh/authorized_keys', open(f'{td}/k.pub').read(), 'root', 'root', 0o644)

# ---------------------------------------------------------------- 17 deleted-but-open (entrypoint starts the holder)
mkd('/var/lib/nova/uplink', 'root', 'root', 0o700)
put(f'{H(17)}/uplink.log', """\
[2049-10-31 03:14:07] nova-uplink: session opened by lvl17
[2049-10-31 03:14:07] nova-uplink: caching lvl18 key -> /var/lib/nova/uplink/cache
[2049-10-31 03:14:08] nova-uplink: policy 4.2 -> cache file unlinked from disk
[2049-10-31 03:14:08] nova-uplink: holding session open. no further output.
""", 'root', L(17))

# ---------------------------------------------------------------- 21 badge (setuid)
cp('/opt/nova/bin/badge', f'{H(21)}/badge', L(22), L(21), 0o4750)

# ---------------------------------------------------------------- 22 callback (setuid + listener)
cp('/opt/nova/bin/callback', f'{H(22)}/callback', L(23), L(22), 0o4750)

# ---------------------------------------------------------------- 23-25 cron
spot = f'/tmp/.k_{hexid(10)}'
put('/usr/local/bin/nova-clock-24', f"""\
#!/bin/bash
# nova-clock-24 :: keeps the maintenance bot's session key somewhere handy
out={spot}
cat /etc/breach_pass/lvl24 > "$out"
chmod 644 "$out"
""", 'root', 'root', 0o755)
put('/usr/local/bin/nova-clock-25', """\
#!/bin/bash
# nova-clock-25 :: drops each operator's key where only they would know to look
me=$(whoami)
spot=$(echo "nova vault $me" | md5sum | cut -d ' ' -f 1)
echo "copying /etc/breach_pass/$me to /tmp/$spot"
cat /etc/breach_pass/$me > /tmp/$spot
chmod 644 /tmp/$spot
""", 'root', 'root', 0o755)
put('/usr/local/bin/nova-drop-26', """\
#!/bin/bash
# nova-drop-26 :: runs every job in the drop box, then deletes it
me=$(whoami)
cd /var/spool/nova/drop || exit 1
echo "running drop-box jobs as $me"
shopt -s nullglob dotglob
for f in *; do
  if [ -f "$f" ]; then
    owner=$(stat --format '%U' -- "$f")
    if [ "$owner" = "lvl25" ]; then
      echo "executing ./$f"
      timeout -s 9 60 "./$f"
    fi
  fi
  rm -rf -- "$f"
done
""", 'root', 'root', 0o755)
mkd('/var/spool/nova')
mkd('/var/spool/nova/drop', L(26), L(25), 0o1730)
for name, user, cmd in (('nova-clock-24', 'lvl24', '/usr/local/bin/nova-clock-24'),
                        ('nova-clock-25', 'lvl25', '/usr/local/bin/nova-clock-25'),
                        ('nova-drop-26', 'lvl26', '/usr/local/bin/nova-drop-26')):
    put(f'/etc/cron.d/{name}', f'# NOVA-9 maintenance\n* * * * * {user} {cmd} >/dev/null 2>&1\n', 'root', 'root', 0o644)

# ---------------------------------------------------------------- 27 git archaeology
work = tempfile.mkdtemp()
genv = {**os.environ, 'HOME': '/root', 'GIT_AUTHOR_NAME': 'V. Okafor', 'GIT_AUTHOR_EMAIL': 'v.okafor@aurelian.orbit',
        'GIT_COMMITTER_NAME': 'V. Okafor', 'GIT_COMMITTER_EMAIL': 'v.okafor@aurelian.orbit'}


def git(*args, date=None, cwd=work):
    env = dict(genv)
    if date:
        env['GIT_AUTHOR_DATE'] = env['GIT_COMMITTER_DATE'] = date
    subprocess.run(['git', *args], cwd=cwd, env=env, check=True, capture_output=True)


def wr(name, text):
    with open(f'{work}/{name}', 'w') as f:
        f.write(text)


git('init', '-q', '-b', 'main')
wr('README.md', '# BLACKBOX\nFlight recorder telemetry for NOVA-9.\n')
git('add', '-A')
git('commit', '-q', '-m', 'initial import', date='2049-08-02T09:12:00Z')
wr('telemetry.csv', 'ts,hull_temp,reactor,o2\n' + ''.join(
    f'2049-08-{d:02d},{R.randint(-40, 20)},{R.randint(60, 99)},{R.randint(18, 21)}\n' for d in range(1, 29)))
git('add', '-A')
git('commit', '-q', '-m', 'add telemetry export', date='2049-08-29T17:40:00Z')
wr('creds.txt', f'lvl28 handover key (ROTATED 2049-09-01, no longer valid): {fake()}\n')
git('add', '-A')
git('commit', '-q', '-m', 'add handover creds', date='2049-09-01T08:00:00Z')
git('rm', '-q', 'creds.txt')
git('commit', '-q', '-m', 'purge creds (audit)', date='2049-09-02T08:00:00Z')
git('checkout', '-q', '-b', 'ops/handover')
wr('handover.txt', f'night shift handover\n--------------------\nlvl28 password: {pw(28)}\nburn after reading.\n')
git('add', '-A')
git('commit', '-q', '-m', 'handover notes for night shift', date='2049-09-14T23:58:00Z')
git('checkout', '-q', 'main')
wr('README.md', '# BLACKBOX\nFlight recorder telemetry for NOVA-9.\n\n'
   '> Q3 audit (2049-09-30): all credentials purged. Stale branches deleted. -- sec-ops\n')
git('add', '-A')
git('commit', '-q', '-m', 'audit sign-off', date='2049-09-30T12:00:00Z')
mkd('/srv/git')
git('clone', '-q', '--bare', work, '/srv/git/blackbox.git', cwd='/')
git('branch', '-D', 'ops/handover', cwd='/srv/git/blackbox.git')
shutil.rmtree(work)
subprocess.run(['chown', '-R', f'root:{L(27)}', '/srv/git/blackbox.git'], check=True)
subprocess.run(['chmod', '-R', 'g+rX,o-rwx', '/srv/git/blackbox.git'], check=True)

# ---------------------------------------------------------------- 28 jail (login shell is novaterm)
mkd(f'{H(28)}/.vault', 'root', L(28), 0o750)
put(f'{H(28)}/.vault/key', f'lvl29 password: {pw(29)}\n', 'root', L(28))

# ---------------------------------------------------------------- 29 PATH hijack (setuid)
cp('/opt/nova/bin/nova-diag', f'{H(29)}/nova-diag', L(30), L(29), 0o4750)

# ---------------------------------------------------------------- 30 core
put(f'{H(30)}/CORE.txt', r"""
        .-''''-.
       /  .--.  \        N O V A - 9   //   C O R E
      /  /    \  \
      |  | () |  |       every ring breached.
      \  \    /  /       the vault is yours.
       \  '--'  /
        '-....-'         -- end of transmission --
""", 'root', L(30))

print('[setup] levels generated', flush=True)
