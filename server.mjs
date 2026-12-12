// BREACH // NOVA-9 server: static UI, game API, and terminal WebSockets.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Box } from './lib/box.mjs';
import { HINT_COST, LAST, LEVELS, TIERS, levelValue } from './lib/levels.mjs';
import { CATS, CTF } from './lib/ctf.mjs';
import { password } from './lib/password.mjs';
import { flag } from './lib/flag.mjs';
import { Progress, pointsFor } from './lib/progress.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5010);
const DATA = process.env.BREACH_DATA || join(ROOT, 'data');
const MAX_SHELLS = 12;

mkdirSync(DATA, { recursive: true });
const seedFile = process.env.BREACH_SEED || join(DATA, 'seed');
if (!existsSync(seedFile)) {
  writeFileSync(seedFile, randomBytes(24).toString('hex') + '\n');
  chmodSync(seedFile, 0o600);
}
const seed = readFileSync(seedFile, 'utf8').trim();
const progress = new Progress(join(DATA, 'progress.json'));
const box = new Box({ boxDir: join(ROOT, 'box'), seedFile });

const NM = join(ROOT, 'node_modules');
const VENDOR = {
  '/vendor/xterm.mjs': `${NM}/@xterm/xterm/lib/xterm.mjs`,
  '/vendor/xterm.css': `${NM}/@xterm/xterm/css/xterm.css`,
  '/vendor/addon-fit.mjs': `${NM}/@xterm/addon-fit/lib/addon-fit.mjs`,
  '/vendor/addon-webgl.mjs': `${NM}/@xterm/addon-webgl/lib/addon-webgl.mjs`,
  '/vendor/jbm-400.woff2': `${NM}/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2`,
  '/vendor/jbm-700.woff2': `${NM}/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2`,
  '/vendor/chakra-500.woff2': `${NM}/@fontsource/chakra-petch/files/chakra-petch-latin-500-normal.woff2`,
  '/vendor/chakra-700.woff2': `${NM}/@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2`,
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

// Hints are only sent once revealed; everything else is public. The flag/password never is.
const publicLevel = (l) => {
  const used = progress.hintsUsed('rings', l.n);
  const solved = progress.isSolved('rings', l.n);
  return {
    n: l.n, name: l.name, story: l.story, goal: l.goal, cmds: l.cmds, value: levelValue(l.n),
    hintCount: l.hints.length, hints: l.hints.slice(0, solved ? l.hints.length : used),
  };
};
const publicChallenge = (c) => {
  const used = progress.hintsUsed('ctf', c.id);
  const solved = progress.isSolved('ctf', c.id);
  return {
    id: c.id, cat: c.cat, title: c.title, value: c.value, story: c.story, prompt: c.prompt, cmds: c.cmds,
    hintCount: c.hints.length, hints: c.hints.slice(0, solved ? c.hints.length : used),
  };
};

const state = () => {
  const u = progress.ringsUnlocked();
  return {
    box: box.view(), score: progress.score, streak: progress.streak, hintCost: HINT_COST,
    rings: {
      total: LEVELS.length, tiers: TIERS, names: LEVELS.map((l) => l.name),
      levels: LEVELS.filter((l) => l.n <= u).map(publicLevel), ...progress.wingView('rings'),
    },
    ctf: { cats: CATS, challenges: CTF.map(publicChallenge), ...progress.wingView('ctf') },
  };
};

const json = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

const body = (req) => new Promise((resolve) => {
  let s = '';
  req.on('data', (c) => { s += c; if (s.length > 10000) req.destroy(); });
  req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } });
});

// Only this page may drive the game: blocks cross-site WebSockets/POSTs and DNS rebinding.
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
// BREACH_PUBLIC=1 relaxes the local-origin guard so the app can be served through a
// trusted tunnel/proxy (the tunnel is then the perimeter). The box has no network and is
// sandboxed, and nothing here stores credentials, so this is safe for sharing a link.
const PUBLIC = process.env.BREACH_PUBLIC === '1';
// Same-origin is always required when a browser is involved: a browser sends Origin on
// every WebSocket and cross-site POST, and its host must equal the host the browser used
// (the forwarded host behind a tunnel). A cross-site page's Origin won't match, so CSWSH
// and CSRF are blocked in public mode too. A request with no Origin is a non-browser
// client (curl, tests): allowed when PUBLIC, else pinned to localhost (blocks DNS rebinding).
const trusted = (req) => {
  const o = req.headers.origin;
  if (!PUBLIC && !HOSTS.has(req.headers.host)) return false; // local: pin Host (stops DNS rebinding)
  if (o === undefined) return true;                          // non-browser client (curl, tests)
  const host = PUBLIC ? (req.headers['x-forwarded-host'] || req.headers.host) : req.headers.host;
  let oh; try { oh = new URL(o).host; } catch { return false; }
  return PUBLIC ? oh === host : HOSTS.has(oh); // public: same-origin behind the tunnel; local: allowlist
};

const validLevel = (n) => Number.isInteger(n) && n >= 0 && n <= LAST;
const challenge = (id) => CTF.find((c) => c.id === id);

async function api(req, res, path) {
  if (req.method === 'GET' && path === '/api/state') return json(res, 200, state());
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  const b = await body(req);
  const n = b.level;
  const u = progress.ringsUnlocked();

  // ---- rings wing
  if (path === '/api/submit') {
    if (!validLevel(n) || n >= LAST || n > u) return json(res, 400, { error: 'level locked' });
    if (String(b.password ?? '').trim() !== password(seed, n + 1)) return json(res, 403, { ok: false });
    const r = progress.record('rings', n, pointsFor(levelValue(n), progress.hintsUsed('rings', n)));
    return json(res, 200, { ok: true, ...r, state: state() });
  }
  if (path === '/api/hint') {
    if (!validLevel(n) || n > u) return json(res, 400, { error: 'level locked' });
    const hints = LEVELS[n].hints;
    if (!Number.isInteger(b.tier) || b.tier < 0 || b.tier >= hints.length) return json(res, 400, { error: 'no such hint' });
    if (!progress.isSolved('rings', n) && !progress.useHint('rings', n, b.tier)) return json(res, 400, { error: 'reveal earlier hints first' });
    return json(res, 200, { hint: hints[b.tier], state: state() });
  }
  if (path === '/api/start') {
    if (validLevel(n) && n <= u) progress.start('rings', n);
    return json(res, 200, { ok: true });
  }

  // ---- ctf wing
  if (path === '/api/ctf/submit') {
    const c = challenge(b.id);
    if (!c) return json(res, 400, { error: 'no such challenge' });
    if (String(b.flag ?? '').trim() !== flag(seed, c.id)) return json(res, 403, { ok: false });
    const r = progress.record('ctf', c.id, pointsFor(c.value, progress.hintsUsed('ctf', c.id)));
    return json(res, 200, { ok: true, ...r, state: state() });
  }
  if (path === '/api/ctf/hint') {
    const c = challenge(b.id);
    if (!c) return json(res, 400, { error: 'no such challenge' });
    if (!Number.isInteger(b.tier) || b.tier < 0 || b.tier >= c.hints.length) return json(res, 400, { error: 'no such hint' });
    if (!progress.isSolved('ctf', c.id) && !progress.useHint('ctf', c.id, b.tier)) return json(res, 400, { error: 'reveal earlier hints first' });
    return json(res, 200, { hint: c.hints[b.tier], state: state() });
  }
  if (path === '/api/ctf/start') {
    if (challenge(b.id)) progress.start('ctf', b.id);
    return json(res, 200, { ok: true });
  }

  if (path === '/api/reset-progress') { progress.reset(); return json(res, 200, state()); }
  if (path === '/api/box/reset') { box.reset(); return json(res, 200, { ok: true }); }
  return json(res, 404, { error: 'not found' });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = decodeURIComponent(url.pathname);
  if (!trusted(req)) { res.writeHead(403); return res.end('forbidden'); }
  try {
    if (path.startsWith('/api/')) return await api(req, res, path);
    const file = VENDOR[path] ?? join(ROOT, 'public', normalize(path === '/' ? '/index.html' : path).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(readFileSync(file));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: e.message });
  }
});

// ---- terminals
const wss = new WebSocketServer({ noServer: true });
let shells = 0;

server.on('upgrade', (req, sock, head) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname !== '/term' || !trusted(req)) return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => openTerm(ws, url.searchParams));
});

async function openTerm(ws, q) {
  const cols = Math.max(20, Math.min(500, Number(q.get('cols')) || 100));
  const rows = Math.max(5, Math.min(200, Number(q.get('rows')) || 30));
  const bail = (msg) => { ws.send(JSON.stringify({ t: 'x', msg })); ws.close(); };

  let user;
  if (q.get('wing') === 'ctf') {
    user = 'ctf';
  } else {
    const level = Number(q.get('level'));
    if (!validLevel(level) || level > progress.ringsUnlocked()) return bail('that ring is still locked');
    user = `lvl${level}`;
  }
  if (box.status !== 'ready') return bail('NOVA-9 is not online yet');
  if (shells >= MAX_SHELLS) return bail(`too many open terminals (max ${MAX_SHELLS})`);

  let sh;
  try { sh = await box.shell(user, cols, rows); } catch (e) { return bail(`could not open shell: ${e.message}`); }
  shells++;
  const done = () => { if (sh) { sh.close(); sh = null; shells--; } };
  sh.stream.on('data', (d) => { if (ws.readyState === 1) ws.send(d); });
  sh.stream.on('end', () => { if (ws.readyState === 1) bail('session closed'); done(); });
  sh.stream.on('error', () => { done(); ws.close(); });
  ws.on('message', (m, isBinary) => {
    if (!sh) return;
    if (isBinary) return sh.stream.write(m);
    let msg; try { msg = JSON.parse(m); } catch { return; }
    if (msg.t === 'i') sh.stream.write(msg.d);
    else if (msg.t === 'r') sh.resize(Math.max(20, Math.min(500, msg.c | 0)), Math.max(5, Math.min(200, msg.r | 0)));
  });
  ws.on('close', done);
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`BREACH // NOVA-9 on http://localhost:${PORT}/`);
  box.on('log', (l) => console.log(l));
  box.boot();
});

const shutdown = async () => {
  console.log('[breach] shutting down');
  if (process.env.BREACH_STOP_BOX === '1') await box.stop();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
