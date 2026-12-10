// Lifecycle of the NOVA-9 Docker box: build the image when box/ changes, keep the
// container running, and open TTY shells into it.
import { execFile, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import Docker from 'dockerode';

const run = promisify(execFile);
export const IMAGE = 'breach-box:latest';
export const NAME = 'breach-box';

function hashDir(dir) {
  const h = createHash('sha256');
  const walk = (d) => {
    for (const f of readdirSync(d).sort()) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else h.update(relative(dir, p)).update('\0').update(readFileSync(p)).update('\0');
    }
  };
  walk(dir);
  return h.digest('hex').slice(0, 16);
}

export class Box extends EventEmitter {
  constructor({ boxDir, seedFile }) {
    super();
    this.boxDir = boxDir;
    this.seedFile = seedFile;
    this.docker = new Docker();
    this.status = 'offline'; // offline | building | starting | ready | error
    this.error = null;
    this.logLines = [];
    this.booting = null;
  }

  log(line) {
    line = String(line).replace(/\x1b\[[0-9;]*m/g, '').trimEnd();
    if (!line) return;
    this.logLines.push(line);
    if (this.logLines.length > 200) this.logLines.shift();
    this.emit('log', line);
  }

  setStatus(s, error = null) {
    this.status = s;
    this.error = error;
    this.emit('status', s);
  }

  view() { return { status: this.status, error: this.error, log: this.logLines.slice(-40) }; }

  boot() {
    this.booting ??= this._boot().finally(() => { this.booting = null; });
    return this.booting;
  }

  async _boot() {
    try {
      const hash = hashDir(this.boxDir);
      await run('docker', ['info', '--format', '{{.ServerVersion}}']).catch(() => {
        throw new Error('Docker is not running. Start it with: sudo systemctl start docker');
      });
      const imageHash = await this.label('image', IMAGE);
      if (imageHash !== hash) {
        this.setStatus('building');
        this.log(`[breach] building the NOVA-9 image (first run takes a minute or two)`);
        await this.build(hash);
      }
      this.setStatus('starting');
      const c = await this.inspect();
      const seedMount = c?.Mounts?.find((m) => m.Destination === '/root/.breach_seed')?.Source;
      if (c && (c.Config.Labels?.['breach.hash'] !== hash || seedMount !== this.seedFile)) {
        this.log('[breach] box changed; replacing the old container');
        await run('docker', ['rm', '-f', NAME]);
      }
      const now = await this.inspect();
      if (!now) {
        this.log('[breach] creating container');
        await run('docker', ['run', '-d', '--init', '--name', NAME, '--hostname', 'nova9', '--network', 'none',
          '--memory', '1g', '--pids-limit', '2048', '--label', `breach.hash=${hash}`,
          '-v', `${this.seedFile}:/root/.breach_seed:ro`, IMAGE]);
      } else if (!now.State.Running) {
        this.log('[breach] waking container');
        await run('docker', ['start', NAME]);
      }
      await this.waitReady();
      this.setStatus('ready');
      this.log('[breach] NOVA-9 online');
    } catch (e) {
      this.log(`[breach] ERROR: ${e.message}`);
      this.setStatus('error', e.message);
    }
  }

  async label(kind, ref) {
    try {
      const { stdout } = await run('docker', [kind, 'inspect', ref, '--format', '{{index .Config.Labels "breach.hash"}}']);
      return stdout.trim();
    } catch { return null; }
  }

  async inspect() {
    try { return await this.docker.getContainer(NAME).inspect(); } catch { return null; }
  }

  build(hash) {
    return new Promise((resolve, reject) => {
      const p = spawn('docker', ['build', '--progress=plain', '--label', `breach.hash=${hash}`, '-t', IMAGE, this.boxDir]);
      const feed = (buf) => buf.toString().split('\n').forEach((l) => this.log(l));
      p.stdout.on('data', feed);
      p.stderr.on('data', feed);
      p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`docker build failed (exit ${code})`))));
    });
  }

  async waitReady() {
    for (let i = 0; i < 240; i++) {
      try { await run('docker', ['exec', NAME, 'test', '-f', '/run/nova/ready']); return; } catch {}
      try {
        await run('docker', ['exec', NAME, 'test', '-f', '/run/nova/failed']);
        const { stdout } = await run('docker', ['logs', '--tail', '20', NAME]);
        throw new Error('level generation failed:\n' + stdout);
      } catch (e) { if (e.message.startsWith('level generation')) throw e; }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('box did not become ready in 2 minutes');
  }

  async reset() {
    this.setStatus('starting');
    this.log('[breach] resetting NOVA-9 (same passwords, fresh files)');
    await run('docker', ['rm', '-f', NAME]).catch(() => {});
    return this.boot();
  }

  async stop() { await run('docker', ['stop', '-t', '2', NAME]).catch(() => {}); }

  /** Opens a login shell as <user> (lvl0..lvl30 or ctf). Returns { stream, resize, close }. */
  async shell(user, cols, rows) {
    const sid = randomBytes(8).toString('hex');
    const c = this.docker.getContainer(NAME);
    const exec = await c.exec({
      Cmd: ['/opt/nova/login', user, sid], User: 'root', Tty: true,
      AttachStdin: true, AttachStdout: true, AttachStderr: true,
      Env: ['TERM=xterm-256color', 'COLORTERM=truecolor', 'LANG=C.UTF-8'],
    });
    const stream = await exec.start({ hijack: true, stdin: true, Tty: true });
    const resize = (w, h) => exec.resize({ w, h }).catch(() => {});
    resize(cols, rows);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      try { stream.end(); stream.destroy(); } catch {}
      run('docker', ['exec', NAME, '/opt/nova/logout', sid]).catch(() => {});
    };
    return { stream, resize, close };
  }
}
