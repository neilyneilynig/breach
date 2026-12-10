#!/usr/bin/env python3
"""CTF BAY network services: the web challenges (localhost:8080) and the credit
vault pwn service (localhost:9001). Binds as root, writes web data, then drops to nobody."""
import os
import socket
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from socketserver import ThreadingTCPServer, StreamRequestHandler
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, '/opt/nova')
from ctflib import flag  # noqa: E402

WEB_ROOT = '/srv/ctfweb'
DOCS = f'{WEB_ROOT}/docs'
F = {k: flag(k) for k in ('web-source', 'web-cookie', 'web-traversal', 'pwn-logic')}

# ---- lay out the web filesystem (as root, before dropping privileges)
os.makedirs(DOCS, exist_ok=True)
with open(f'{DOCS}/briefing.txt', 'w') as fp:
    fp.write('NOVA-9 archive reader. Pass ?doc=<name> to read a file from this folder.\n')
with open(f'{DOCS}/changelog.txt', 'w') as fp:
    fp.write('v2.1 added the archive reader\nv2.0 migrated to the new lobby\n')
# the traversal target sits one level above the docs folder, unreadable to the ctf user
with open(f'{WEB_ROOT}/staff_flag', 'w') as fp:
    fp.write(F['web-traversal'] + '\n')
os.chown(f'{WEB_ROOT}/staff_flag', 65534, 65534)  # the server (nobody) may read it
os.chmod(f'{WEB_ROOT}/staff_flag', 0o600)          # the ctf user may not read it directly

LOBBY = f"""<!doctype html>
<html><head><title>NOVA-9 // crew portal</title></head>
<body>
<h1>NOVA-9 crew portal</h1>
<p>Welcome back, operator. The vault is staff-only.</p>
<!-- TODO before launch: remove this note. staff flag: {F['web-source']} -->
<ul>
  <li><a href="/vault">/vault</a> &mdash; staff records</li>
  <li><a href="/read?doc=briefing.txt">/read?doc=briefing.txt</a> &mdash; archive reader</li>
</ul>
</body></html>
"""


class Web(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, body, ctype='text/html; charset=utf-8'):
        body = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/':
            return self.reply(200, LOBBY)
        if u.path == '/vault':
            cookie = self.headers.get('Cookie', '')
            if 'access=granted' in cookie:
                return self.reply(200, f'<h1>Staff vault</h1><p>Clearance confirmed.</p><p>{F["web-cookie"]}</p>')
            return self.reply(403, '<h1>403</h1><p>Guests cannot enter the vault. Staff set an access cookie.</p>')
        if u.path == '/read':
            doc = parse_qs(u.query).get('doc', [''])[0]
            try:
                with open(os.path.join(DOCS, doc), 'rb') as fp:   # intentionally not sanitized
                    return self.reply(200, fp.read(), 'text/plain; charset=utf-8')
            except (OSError, ValueError):
                return self.reply(404, 'no such document', 'text/plain')
        return self.reply(404, 'not found', 'text/plain')


class Vault(StreamRequestHandler):
    timeout = 120

    def handle(self):
        w = lambda s: self.wfile.write((s + '\n').encode())
        balance = 100
        w('NOVA CREDIT VAULT :: balance 100 credits. clearance costs 1000.')
        w('commands: WITHDRAW <n> (max 100 per call) | BUY | QUIT')
        try:
            while True:
                self.wfile.write(b'> ')
                line = self.rfile.readline()
                if not line:
                    break
                parts = line.decode('utf-8', 'replace').split()
                if not parts:
                    continue
                cmd = parts[0].upper()
                if cmd == 'WITHDRAW':
                    try:
                        amt = int(parts[1])
                    except (IndexError, ValueError):
                        w('usage: WITHDRAW <n>')
                        continue
                    if amt > 100:
                        w('policy: cannot withdraw more than 100 per call.')
                        continue
                    balance -= amt            # no lower bound: a negative withdrawal is a deposit
                    w(f'balance: {balance}')
                elif cmd == 'BUY':
                    if balance >= 1000:
                        w(f'clearance granted: {F["pwn-logic"]}')
                        break
                    w(f'need 1000 credits, you have {balance}.')
                elif cmd in ('QUIT', 'EXIT'):
                    break
                else:
                    w('unknown command')
        except (socket.timeout, ConnectionError, OSError):
            pass


def main():
    ThreadingTCPServer.allow_reuse_address = True
    web = ThreadingHTTPServer(('127.0.0.1', 8080), Web)
    vault = ThreadingTCPServer(('127.0.0.1', 9001), Vault)

    os.setgroups([])
    os.setgid(65534)
    os.setuid(65534)

    print('[ctf-web] up', flush=True)
    threading.Thread(target=vault.serve_forever, daemon=True).start()
    web.serve_forever()


if __name__ == '__main__':
    main()
