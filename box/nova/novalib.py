"""Shared NOVA-9 secrets. Must match lib/password.mjs on the host exactly."""
import base64
import hashlib

SEED = open('/root/.breach_seed').read().strip()
LAST = 30


def pw(n):
    d = hashlib.sha256(f'{SEED}:lvl{n}'.encode()).digest()
    return ''.join(c for c in base64.b64encode(d).decode() if c.isalnum())[:32]


def sr(label, mod):
    """Seeded integer in [0, mod) for a label."""
    d = hashlib.sha256(f'{SEED}:{label}'.encode()).digest()
    return int.from_bytes(d[:8], 'big') % mod


RELAY_PORT = 40000 + sr('relay', 10000)          # level 19
PIN_PORT = 30002                                 # level 26
PIN = f"{sr('pin', 10000):04d}"
VAULT_SOCK = '/run/nova/vault.sock'              # level 18


def _scan_ports():
    ports, i = [], 0
    while len(ports) < 6:
        p = 31000 + sr(f'scan{i}', 1001)
        if p not in ports:
            ports.append(p)
        i += 1
    return ports


SCAN_PORTS = _scan_ports()                       # level 20: [0..3] plain echo, [4] tls echo, [5] tls honest
