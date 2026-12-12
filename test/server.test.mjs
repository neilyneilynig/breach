// End-to-end: boots the server on a spare port against the real box and plays through the API.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { password } from '../lib/password.mjs';
import { flag } from '../lib/flag.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const PORT = 5099;
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), 'breach-test-'));
const seedPath = join(ROOT, 'data/seed'); // share the real seed so the box is left alone
const seed = readFileSync(seedPath, 'utf8').trim();
let srv;

const post = (p, b) => fetch(base + p, { method: 'POST', body: JSON.stringify(b) });
const getState = async () => (await fetch(base + '/api/state')).json();

before(async () => {
  srv = spawn('node', ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT, BREACH_DATA: data, BREACH_SEED: seedPath }, stdio: 'ignore' });
  for (let i = 0; i < 240; i++) {
    try { if ((await getState()).box.status === 'ready') return; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('server/box never became ready');
});
after(() => srv?.kill());

test('host password derivation matches the box', () => {
  for (const n of [0, 1, 17, 30]) {
    const inBox = execFileSync('docker', ['exec', 'breach-box', 'cat', `/etc/breach_pass/lvl${n}`]).toString().trim();
    assert.equal(password(seed, n), inBox);
  }
});

test('fresh player sees only level 0', async () => {
  const s = await getState();
  assert.equal(s.rings.unlocked, 0);
  assert.deepEqual(s.rings.levels.map((l) => l.n), [0]);
  assert.equal(s.rings.levels[0].hints.length, 0, 'hints stay hidden until revealed');
  assert.equal(s.ctf.challenges.length, 19);
  assert.equal(s.ctf.challenges[0].hints.length, 0, 'ctf hints hidden until revealed');
});

test('wrong and locked submissions are rejected', async () => {
  assert.equal((await post('/api/submit', { level: 0, password: 'nope' })).status, 403);
  assert.equal((await post('/api/submit', { level: 5, password: password(seed, 6) })).status, 400);
});

test('hints unlock in order and cost points', async () => {
  assert.equal((await post('/api/hint', { level: 0, tier: 1 })).status, 400);
  const r = await (await post('/api/hint', { level: 0, tier: 0 })).json();
  assert.match(r.hint, /ls/);
});

test('right password (with stray whitespace) unlocks the next ring', async () => {
  const r = await (await post('/api/submit', { level: 0, password: `  ${password(seed, 1)}\n` })).json();
  assert.equal(r.ok, true);
  assert.equal(r.points, 85); // 100 minus one 15% hint
  assert.equal(r.state.rings.unlocked, 1);
  const again = await (await post('/api/submit', { level: 0, password: password(seed, 1) })).json();
  assert.equal(again.first, false);
  assert.equal(again.state.score, 85);
});

test('terminal opens a real shell as the level user, locked levels refused', async () => {
  const out = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/term?level=1&cols=80&rows=24`);
    let buf = '';
    ws.on('message', (d, bin) => {
      buf += d.toString();
      if (buf.includes('__ME=lvl1')) { ws.close(); resolve(buf); }
    });
    ws.on('open', () => setTimeout(() => ws.send(JSON.stringify({ t: 'i', d: 'echo __ME=$(whoami)\r' })), 800));
    ws.on('error', reject);
    setTimeout(() => reject(new Error('no shell output: ' + buf)), 10000);
  });
  assert.match(out, /__ME=lvl1/);

  const refused = await new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/term?level=9`);
    ws.on('message', (d) => resolve(JSON.parse(d.toString())));
  });
  assert.equal(refused.t, 'x');
});

test('ctf: wrong flag rejected, right flag (with whitespace) scores and persists', async () => {
  assert.equal((await post('/api/ctf/submit', { id: 'crypto-xor', flag: 'BREACH{nope}' })).status, 403);
  const r = await (await post('/api/ctf/submit', { id: 'crypto-xor', flag: `  ${flag(seed, 'crypto-xor')}\n` })).json();
  assert.equal(r.ok, true);
  assert.equal(r.points, 100);
  assert.ok(r.state.ctf.solved['crypto-xor']);
  assert.equal(r.state.score, 185); // 85 from ring 0 + 100 from this
  const again = await (await post('/api/ctf/submit', { id: 'crypto-xor', flag: flag(seed, 'crypto-xor') })).json();
  assert.equal(again.first, false);
});

test('ctf: a shell opens as the ctf user', async () => {
  const out = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/term?wing=ctf&cols=80&rows=24`);
    let buf = '';
    ws.on('message', (d) => { buf += d.toString(); if (buf.includes('__WHO=ctf')) { ws.close(); resolve(buf); } });
    ws.on('open', () => setTimeout(() => ws.send(JSON.stringify({ t: 'i', d: 'echo __WHO=$(whoami)\r' })), 800));
    ws.on('error', reject);
    setTimeout(() => reject(new Error('no ctf shell: ' + buf)), 10000);
  });
  assert.match(out, /__WHO=ctf/);
});

test('foreign pages cannot drive the game (CSWSH / CSRF / DNS rebinding)', async () => {
  const evil = { origin: 'http://evil.example' };
  assert.equal((await fetch(base + '/api/submit', { method: 'POST', headers: evil, body: '{}' })).status, 403);
  const rebound = await new Promise((resolve) => {
    import('node:http').then(({ request }) => {
      request({ host: '127.0.0.1', port: PORT, path: '/api/state', headers: { host: `attacker.example:${PORT}` } },
        (r) => resolve(r.statusCode)).end();
    });
  });
  assert.equal(rebound, 403);
  const ws = await new Promise((resolve) => {
    const w = new WebSocket(`ws://127.0.0.1:${PORT}/term?level=0`, { headers: evil });
    w.on('open', () => resolve('opened'));
    w.on('error', () => resolve('refused'));
  });
  assert.equal(ws, 'refused');
});
