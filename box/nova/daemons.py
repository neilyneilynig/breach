#!/usr/bin/env python3
"""NOVA-9 network services (levels 18, 19, 20, 26). Binds as root, then drops to nobody."""
import asyncio
import os
import ssl
import sys

sys.path.insert(0, '/opt/nova')
from novalib import PIN, PIN_PORT, RELAY_PORT, SCAN_PORTS, VAULT_SOCK, pw  # noqa: E402

P = {n: pw(n) for n in (18, 19, 20, 21, 26, 27)}


async def readline(reader, timeout=300):
    try:
        line = await asyncio.wait_for(reader.readline(), timeout)
    except (asyncio.TimeoutError, ConnectionError, ssl.SSLError):
        return None
    if not line:
        return None
    return line.decode(errors='replace').strip('\r\n')


def sender(writer):
    return lambda s: writer.write((s + '\n').encode())


async def finish(writer):
    try:
        await writer.drain()
        writer.close()
        await writer.wait_closed()
    except Exception:
        pass


# level 18: UNIX socket vault
async def vault(reader, writer):
    w = sender(writer)
    w('NOVA VAULT v2.3 :: unix control channel')
    w('type HELP for commands')
    while True:
        await writer.drain()
        line = await readline(reader)
        if line is None:
            break
        cmd, _, arg = line.strip().partition(' ')
        cmd = cmd.upper()
        if cmd == 'HELP':
            w('commands: HELP, STATUS, AUTH <lvl18 password>, QUIT')
        elif cmd == 'STATUS':
            w('vault: SEALED | operators online: 0 | last audit: 2049-09-30')
        elif cmd == 'AUTH':
            if arg.strip() == P[18]:
                w(f'VAULT OPEN :: lvl19 password: {P[19]}')
            else:
                w('DENIED :: that is not the lvl18 password')
        elif cmd in ('QUIT', 'EXIT', 'BYE'):
            w('channel closed')
            break
        elif cmd == '':
            continue
        else:
            w(f'unknown command: {cmd} (try HELP)')
    await finish(writer)


# level 19: relay on an undisclosed port
async def relay(reader, writer):
    w = sender(writer)
    while True:
        line = await readline(reader)
        if line is None:
            break
        if line.strip() == P[19]:
            w(f'RELAY ACCEPTED :: lvl20 password: {P[20]}')
        else:
            w('RELAY REJECTED')
        await writer.drain()
    await finish(writer)


# level 20: decoys echo, one TLS service tells the truth
async def echo(reader, writer):
    while True:
        line = await readline(reader, 60)
        if line is None:
            break
        writer.write((line + '\n').encode())
        await writer.drain()
    await finish(writer)


async def honest(reader, writer):
    w = sender(writer)
    line = await readline(reader, 60)
    if line is not None:
        if line.strip() == P[20]:
            w(f'Correct. lvl21 password: {P[21]}')
        else:
            w('Wrong. Disconnecting.')
    await finish(writer)


# level 26: combination lock
async def lock(reader, writer):
    w = sender(writer)
    w("NOVA COMBINATION LOCK :: send '<lvl26 password> <4-digit pin>' on one line")
    await writer.drain()
    while True:
        line = await readline(reader, 120)
        if line is None:
            break
        parts = line.split()
        if len(parts) != 2:
            w("Format: <lvl26 password> <4-digit pin>")
        elif parts[0] != P[26]:
            w('Wrong password.')
        elif not (len(parts[1]) == 4 and parts[1].isdigit()):
            w('PIN must be exactly 4 digits.')
        elif parts[1] != PIN:
            w('Wrong! Try again.')
        else:
            w(f'UNLOCKED :: lvl27 password: {P[27]}')
            break
        await writer.drain()
    await finish(writer)


async def main():
    ctx = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
    ctx.load_cert_chain('/opt/nova/tls.crt', '/opt/nova/tls.key')

    try:
        os.unlink(VAULT_SOCK)
    except FileNotFoundError:
        pass
    servers = [await asyncio.start_unix_server(vault, VAULT_SOCK)]
    os.chmod(VAULT_SOCK, 0o666)
    servers.append(await asyncio.start_server(relay, '127.0.0.1', RELAY_PORT))
    for p in SCAN_PORTS[:4]:
        servers.append(await asyncio.start_server(echo, '127.0.0.1', p))
    servers.append(await asyncio.start_server(echo, '127.0.0.1', SCAN_PORTS[4], ssl=ctx))
    servers.append(await asyncio.start_server(honest, '127.0.0.1', SCAN_PORTS[5], ssl=ctx))
    servers.append(await asyncio.start_server(lock, '127.0.0.1', PIN_PORT))

    os.setgroups([])
    os.setgid(65534)
    os.setuid(65534)
    print('[daemons] up', flush=True)
    await asyncio.gather(*(s.serve_forever() for s in servers))


if __name__ == '__main__':
    asyncio.run(main())
