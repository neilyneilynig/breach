import { Terminal } from '/vendor/xterm.mjs';
import { FitAddon } from '/vendor/addon-fit.mjs';
import { WebglAddon } from '/vendor/addon-webgl.mjs';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
const pad = (n) => String(n).padStart(2, '0');
const clock = (ms) => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const sentence = (s) => s.charAt(0) + s.slice(1).toLowerCase();

let S = null;          // server state
let sel = 0;           // selected level
const shells = [];
let active = null;
const prefs = Object.assign({ crt: true, sound: true }, JSON.parse(localStorage.getItem('breach.prefs') || '{}'));

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const load = async () => { S = (await api('/api/state')).data; };
const meta = (n) => S.levels.find((l) => l.n === n);
const LAST = () => S.total - 1;

// ------------------------------------------------------------------ sound
let ac;
function beep(seq) {
  if (!prefs.sound) return;
  ac ??= new AudioContext();
  let t = ac.currentTime;
  for (const [f, d, type, v] of seq) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
    t += d * 0.75;
  }
}
const sfxGranted = () => beep([[523, .1, 'triangle', .07], [659, .1, 'triangle', .07], [784, .1, 'triangle', .07], [1047, .35, 'triangle', .08]]);
const sfxDenied = () => beep([[180, .16, 'sawtooth', .045], [120, .28, 'sawtooth', .045]]);

// ------------------------------------------------------------------ station map
const RINGS = [
  { from: 0, to: 9, r0: 84, r1: 97 },
  { from: 10, to: 15, r0: 69, r1: 81 },
  { from: 16, to: 22, r0: 54, r1: 66 },
  { from: 23, to: 29, r0: 39, r1: 51 },
];
const CORE_R = 30;
const pt = (r, a) => [100 + r * Math.cos((a * Math.PI) / 180), 100 + r * Math.sin((a * Math.PI) / 180)].map((v) => +v.toFixed(2));
function sector(r0, r1, a0, a1) {
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  const big = a1 - a0 > 180 ? 1 : 0;
  return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
}
const status = (n) => {
  const s = S.progress.solved[n];
  if (s) return `solved${s.ms ? ` in ${clock(s.ms)}` : ''}, ${s.points} points`;
  if (n === S.progress.unlocked) return 'you are here';
  return 'locked';
};

function renderMap(svg, big) {
  const u = S.progress.unlocked, solved = S.progress.solved;
  let h = '';
  for (let a = 0; a < 360; a += 5) {
    const [x0, y0] = pt(98.6, a), [x1, y1] = pt(a % 45 === 0 ? 103 : 100.4, a);
    h += `<line class="tick" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`;
  }
  for (const a of [45, 135, 225, 315]) {
    const [x0, y0] = pt(CORE_R + 1, a), [x1, y1] = pt(97, a);
    h += `<line class="spoke" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`;
  }
  for (const ring of RINGS) {
    const m = ring.to - ring.from + 1, span = 360 / m;
    const gap = (1.8 / ((ring.r0 + ring.r1) / 2)) * (180 / Math.PI);
    for (let i = 0; i < m; i++) {
      const n = ring.from + i;
      const a0 = -90 + i * span + gap / 2, a1 = -90 + (i + 1) * span - gap / 2;
      const cls = ['seg', solved[n] ? 'breached' : n === u ? 'current' : '', n <= u ? 'open' : '', n === sel ? 'selected' : ''].join(' ');
      h += `<path class="${cls}" data-n="${n}" d="${sector(ring.r0, ring.r1, a0, a1)}"><title>Ring ${n}: ${esc(S.names[n])} (${status(n)})</title></path>`;
      if (big) {
        const [x, y] = pt((ring.r0 + ring.r1) / 2, (a0 + a1) / 2);
        h += `<text class="seg-num ${solved[n] ? 'on' : n === u ? 'cur' : ''}" x="${x}" y="${y}">${n}</text>`;
      }
    }
  }
  const coreOpen = u >= LAST();
  h += `<circle class="core ${coreOpen ? 'open' : ''} ${sel === LAST() ? 'selected' : ''}" data-n="${LAST()}" cx="100" cy="100" r="${CORE_R}"><title>The vault core (${coreOpen ? 'breached' : 'locked'})</title></circle>`;
  if (big) h += `<text class="seg-num ${coreOpen ? 'on' : ''}" x="100" y="100" style="font-size:6px">CORE</text>`;
  svg.innerHTML = h;
}

function pulseBreach(n) {
  for (const svg of [$('#miniMap'), $('#bigMap')]) svg.querySelector(`.seg[data-n="${n}"]`)?.classList.add('just');
}

function onMapClick(e, closeAfter) {
  const t = e.target.closest('[data-n]');
  if (!t) return;
  const n = +t.dataset.n;
  if (n > S.progress.unlocked) return;
  select(n);
  if (closeAfter) toggleMap(false);
}

function renderLegend() {
  $('#legend').innerHTML = S.tiers.map((t) => {
    const ids = Array.from({ length: t.to - t.from + 1 }, (_, i) => t.from + i);
    const done = t.id === 'core' ? (S.progress.unlocked >= LAST() ? 1 : 0) : ids.filter((n) => S.progress.solved[n]).length;
    return `<li class="${done === ids.length ? 'done' : ''}"><span>${sentence(t.name)}</span><span>${done} of ${ids.length}</span></li>`;
  }).join('');
}

function toggleMap(show = $('#mapOverlay').hidden) {
  $('#mapOverlay').hidden = !show;
  if (show) { renderMap($('#bigMap'), true); renderLegend(); $('#mapClose').focus(); }
  else active?.term?.focus();
}

// ------------------------------------------------------------------ briefing panel
function renderStats() {
  const p = S.progress;
  $('#stScore').textContent = p.score.toLocaleString();
  $('#stRings').textContent = `${Object.keys(p.solved).length} of ${LAST()}`;
  $('#stStreak').textContent = plural(p.streak, 'day');
}

function renderLevel() {
  const n = sel, L = meta(n);
  const tier = S.tiers.find((t) => n >= t.from && n <= t.to);
  const head = `<header class="lv-head"><div class="lv-num">${pad(n)}</div><h1>${esc(L.name)}</h1>
    <div class="lv-meta">${n === LAST() ? 'The vault core' : `${sentence(tier.name)} ring, worth ${L.value} points`}</div></header>`;
  const story = `<p class="story">${md(L.story)}</p><p class="goal">${md(L.goal)}</p>`;

  if (n === LAST()) {
    const solved = Object.values(S.progress.solved);
    const time = solved.reduce((a, s) => a + (s.ms || 0), 0);
    const hints = solved.reduce((a, s) => a + (s.hints || 0), 0);
    $('#level').innerHTML = `${head}${story}<div class="finale"><p>Final score <strong>${S.progress.score.toLocaleString()}</strong>, total time on rings <strong>${clock(time)}</strong>, ${plural(hints, 'hint')} used.</p></div>`;
    return;
  }

  const solved = S.progress.solved[n];
  const hints = Array.from({ length: L.hintCount }, (_, i) => {
    if (i < L.hints.length) return `<li><p>${md(L.hints[i])}</p></li>`;
    const cost = Math.round(L.value * S.hintCost[i]);
    const next = i === L.hints.length;
    return `<li class="${next ? '' : 'locked'}"><button type="button" data-hint="${i}" ${next ? '' : 'disabled'}>Show hint ${i + 1}<span>costs ${cost} points</span></button></li>`;
  }).join('');

  $('#level').innerHTML = `${head}${story}
    <h2>Commands you may need</h2>
    <ul class="cmds">${L.cmds.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    <form class="key" id="keyForm" autocomplete="off">
      <label for="keyIn">Password for lvl${n + 1}</label>
      <div class="row">
        <input id="keyIn" name="key" spellcheck="false" autocapitalize="off" placeholder="paste it here">
        <button class="go" type="submit">Unlock lvl${n + 1}</button>
      </div>
      <p class="msg" id="keyMsg">${solved ? 'Already unlocked. You can still check a password here.' : ''}</p>
      <p class="clock" id="clock"></p>
    </form>
    ${L.hintCount ? `<h2>Hints</h2><ul class="hints">${hints}</ul>` : ''}`;
  tickClock();
}

function tickClock() {
  const el = $('#clock');
  if (!el || !S) return;
  const s = S.progress.solved[sel], st = S.progress.started[sel];
  el.textContent = s ? `Solved${s.ms ? ` in ${clock(s.ms)}` : ''} for ${s.points} points${s.hints ? `, ${plural(s.hints, 'hint')} used` : ''}.`
    : st ? `On this ring for ${clock(Date.now() - st)}.` : '';
}
setInterval(tickClock, 1000);

function render() {
  renderStats();
  renderMap($('#miniMap'), false);
  if (!$('#mapOverlay').hidden) { renderMap($('#bigMap'), true); renderLegend(); }
  renderLevel();
}

async function select(n) {
  sel = n;
  render();
  if (!S.progress.solved[n] && !S.progress.started[n]) {
    await api('/api/start', { level: n });
    S.progress.started[n] = Date.now();
    tickClock();
  }
  if (S.box.status === 'ready') ensureShell(n);
}

// key submission + hints (delegated: the panel re-renders)
$('#level').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, input = $('#keyIn'), msg = $('#keyMsg'), btn = form.querySelector('.go');
  const n = sel, guess = input.value.trim();
  if (!guess) { input.focus(); return; }
  btn.disabled = true;
  const { status, data } = await api('/api/submit', { level: n, password: guess });
  btn.disabled = false;
  form.classList.remove('denied', 'granted');
  void form.offsetWidth; // restart the animation
  if (data.ok) {
    const wasNew = data.first;
    S = data.state;
    form.classList.add('granted');
    msg.className = 'msg good';
    msg.textContent = wasNew ? `Access granted. lvl${n + 1} is yours, +${data.points} points.` : `Correct. That is lvl${n + 1}'s password.`;
    input.value = '';
    sfxGranted();
    renderStats();
    renderMap($('#miniMap'), false);
    if (wasNew) {
      pulseBreach(n);
      setTimeout(() => {
        if (n + 1 === LAST()) showVictory();
        else select(n + 1);
      }, 1500);
    }
  } else {
    form.classList.add('denied');
    msg.className = 'msg bad';
    msg.textContent = status === 403 ? `That is not the password for lvl${n + 1}. Check for missing characters.` : (data.error || 'Something went wrong. Try again.');
    sfxDenied();
    input.select();
  }
});

$('#level').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-hint]');
  if (!b) return;
  b.disabled = true;
  const { data } = await api('/api/hint', { level: sel, tier: +b.dataset.hint });
  if (data.state) { S = data.state; render(); }
});

function showVictory() {
  const solved = Object.values(S.progress.solved);
  const time = solved.reduce((a, s) => a + (s.ms || 0), 0);
  $('#victoryStats').innerHTML = `All 30 rings breached. Score <strong>${S.progress.score.toLocaleString()}</strong>, ${clock(time)} on the rings, ${plural(solved.reduce((a, s) => a + (s.hints || 0), 0), 'hint')} used.`;
  $('#victory').hidden = false;
  $('#victoryClose').focus();
}
$('#victoryClose').onclick = () => { $('#victory').hidden = true; select(LAST()); };

// ------------------------------------------------------------------ terminals
const THEME = {
  background: 'rgba(0,0,0,0)', foreground: '#ffc978', cursor: '#ffb547', cursorAccent: '#060a13',
  selectionBackground: 'rgba(127,227,255,0.28)',
  black: '#1c2740', red: '#ff5470', green: '#9be8a8', yellow: '#ffd27a', blue: '#7aa8ff', magenta: '#ff8bd8', cyan: '#7fe3ff', white: '#d6e2f5',
  brightBlack: '#6a7a9c', brightRed: '#ff7a8f', brightGreen: '#bff5c8', brightYellow: '#ffe3a8', brightBlue: '#a6c4ff', brightMagenta: '#ffb3e6', brightCyan: '#b5f0ff', brightWhite: '#ffffff',
};

class Shell {
  constructor(level) {
    this.level = level;
    this.dead = false;
    this.el = document.createElement('div');
    this.el.className = 'screen boot-in';
    $('#screens').append(this.el);
    this.tab = document.createElement('div');
    this.tab.className = 'tab';
    this.tab.setAttribute('role', 'tab');
    this.tab.innerHTML = `<span class="who">lvl${level}@nova9</span><button class="x" type="button" aria-label="Close lvl${level} terminal">×</button>`;
    $('#tabs').insertBefore(this.tab, $('.add-wrap'));
    this.tab.addEventListener('click', (e) => (e.target.closest('.x') ? this.close() : activate(this)));
    shells.push(this);
    activate(this);

    const t = this.term = new Terminal({
      fontFamily: '"JetBrains Mono", ui-monospace, monospace', fontSize: 14, lineHeight: 1.2,
      cursorBlink: true, cursorStyle: 'block', allowTransparency: true, scrollback: 5000, theme: THEME,
    });
    this.fit = new FitAddon();
    t.loadAddon(this.fit);
    t.open(this.el);
    try {
      const gl = new WebglAddon();
      gl.onContextLoss(() => { gl.dispose(); this.el.classList.remove('gl'); });
      t.loadAddon(gl);
      this.el.classList.add('gl');
    } catch { /* DOM renderer fallback */ }
    this.refit();

    // copy on select, Ctrl+Shift+C / Ctrl+Shift+V / Ctrl+V
    t.onSelectionChange(() => { const s = t.getSelection(); if (s) navigator.clipboard?.writeText(s).catch(() => {}); });
    t.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown' || !e.ctrlKey) return true;
      if (e.shiftKey && e.code === 'KeyC') { navigator.clipboard?.writeText(t.getSelection()); return false; }
      if (e.code === 'KeyV') { navigator.clipboard?.readText().then((s) => t.paste(s)).catch(() => {}); return false; }
      return true;
    });
    t.onData((d) => {
      if (this.dead) { if (d === '\r') this.connect(); return; }
      this.send({ t: 'i', d });
    });
    t.onResize(({ cols, rows }) => this.send({ t: 'r', c: cols, r: rows }));
    this.ro = new ResizeObserver(() => this.refit());
    this.ro.observe(this.el);
    this.connect();
    setTimeout(() => this.el.classList.remove('boot-in'), 500);
  }

  refit() {
    if (!this.term || !this.el.classList.contains('on')) return;
    try { this.fit.fit(); } catch {}
  }

  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  connect() {
    this.dead = false;
    this.tab.classList.remove('dead');
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/term?level=${this.level}&cols=${this.term.cols}&rows=${this.term.rows}`);
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (e) => {
      if (typeof e.data === 'string') {
        try { const m = JSON.parse(e.data); if (m.t === 'x') this.ended(m.msg); } catch {}
        return;
      }
      this.term.write(new Uint8Array(e.data));
    };
    ws.onclose = () => this.ended();
  }

  ended(msg) {
    if (this.dead || this.closing) return;
    this.dead = true;
    this.tab.classList.add('dead');
    this.term.write(`\r\n\x1b[38;5;240m── ${msg || 'connection lost'}. Press Enter to reconnect. ──\x1b[0m\r\n`);
  }

  close() {
    this.closing = true;
    this.ws?.close();
    this.ro.disconnect();
    this.term.dispose();
    this.el.remove();
    this.tab.remove();
    shells.splice(shells.indexOf(this), 1);
    if (active === this) activate(shells.at(-1) || null);
    emptyState();
  }
}

function activate(s) {
  active = s;
  for (const x of shells) {
    x.el.classList.toggle('on', x === s);
    x.tab.setAttribute('aria-selected', String(x === s));
  }
  if (s) requestAnimationFrame(() => { s.refit(); s.term?.refresh(0, s.term.rows - 1); s.term?.focus(); });
  emptyState();
}

function emptyState() {
  let e = $('#screens .empty');
  if (shells.length) { e?.remove(); return; }
  if (!e) { e = document.createElement('div'); e.className = 'empty'; $('#screens').append(e); }
  e.innerHTML = S?.box?.status === 'ready' ? '<p>No terminal open.<br>Pick a ring on the map, or press + to open a shell.</p>' : '<p>Waiting for NOVA-9…</p>';
}

function ensureShell(n) {
  const s = shells.find((x) => x.level === n && !x.dead) || shells.find((x) => x.level === n);
  if (s) { activate(s); if (s.dead) s.connect(); return; }
  new Shell(n);
}

// + menu: open another shell as any unlocked user
const menu = $('#shellMenu');
$('#addBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!menu.hidden) { menu.hidden = true; return; }
  const users = Array.from({ length: S.progress.unlocked + 1 }, (_, n) => n).reverse();
  menu.innerHTML = '<p>Open a new shell as</p>' + users.map((n) => `<button type="button" data-n="${n}">lvl${n} <span class="muted">${esc(S.names[n])}</span></button>`).join('');
  const r = $('#addBtn').getBoundingClientRect();
  menu.style.left = `${Math.min(r.left, innerWidth - 230)}px`;
  menu.style.top = `${r.bottom + 6}px`;
  menu.hidden = false;
  menu.querySelector('button')?.focus();
});
menu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-n]');
  if (!b) return;
  menu.hidden = true;
  if (S.box.status === 'ready') new Shell(+b.dataset.n);
});

// ------------------------------------------------------------------ settings
function applyPrefs() {
  document.body.classList.toggle('crt', prefs.crt);
  $('#optCrt').checked = prefs.crt;
  $('#optSound').checked = prefs.sound;
  localStorage.setItem('breach.prefs', JSON.stringify(prefs));
}
$('#optCrt').onchange = (e) => { prefs.crt = e.target.checked; applyPrefs(); };
$('#optSound').onchange = (e) => { prefs.sound = e.target.checked; applyPrefs(); };
$('#setBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const pop = $('#settings');
  pop.hidden = !pop.hidden;
  $('#setBtn').setAttribute('aria-expanded', String(!pop.hidden));
});
$('#resetBox').onclick = async () => {
  $('#settings').hidden = true;
  await api('/api/box/reset', {});
  for (const s of [...shells]) s.close();
  await load();
  await waitForBox();
  ensureShell(sel);
};
const resetBtn = $('#resetProgress');
resetBtn.onclick = async () => {
  if (!resetBtn.classList.contains('armed')) {
    resetBtn.classList.add('armed');
    resetBtn.textContent = 'Click again to erase everything';
    setTimeout(() => { resetBtn.classList.remove('armed'); resetBtn.textContent = 'Erase my progress'; }, 4000);
    return;
  }
  S = (await api('/api/reset-progress', {})).data;
  resetBtn.classList.remove('armed');
  resetBtn.textContent = 'Erase my progress';
  $('#settings').hidden = true;
  for (const s of [...shells]) s.close();
  select(0);
};

// ------------------------------------------------------------------ global keys / clicks
document.addEventListener('click', (e) => {
  if (!e.target.closest('#settings, #setBtn')) { $('#settings').hidden = true; $('#setBtn').setAttribute('aria-expanded', 'false'); }
  if (!e.target.closest('#shellMenu, #addBtn')) menu.hidden = true;
});
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest?.('input, textarea, .xterm');
  if (e.key === 'Escape') {
    if (!$('#mapOverlay').hidden) toggleMap(false);
    $('#settings').hidden = true;
    menu.hidden = true;
    if (e.target.id === 'keyIn') active?.term?.focus();
  } else if (!typing && (e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    toggleMap();
  }
});
$('#mapBtn').onclick = () => toggleMap(true);
$('#markBtn').onclick = (e) => { e.preventDefault(); toggleMap(true); };
$('#miniWrap').onclick = () => toggleMap(true);
$('#mapClose').onclick = () => toggleMap(false);
$('#bigMap').addEventListener('click', (e) => onMapClick(e, true));
$('#bigMap').addEventListener('mouseover', (e) => {
  const t = e.target.closest('[data-n]');
  if (t) $('#mapTip').textContent = +t.dataset.n === LAST() ? 'The vault core' : `Ring ${t.dataset.n}: ${S.names[t.dataset.n]}, ${status(+t.dataset.n)}`;
});

// ------------------------------------------------------------------ boot
function waitForBox() {
  return new Promise((resolve) => {
    const tick = async () => {
      await load();
      const b = S.box;
      if (b.status === 'ready') { $('#boot').hidden = true; emptyState(); return resolve(); }
      $('#boot').hidden = false;
      $('#bootTitle').textContent = b.status === 'building' ? 'Building the NOVA-9 box' : b.status === 'error' ? 'NOVA-9 did not start' : 'Bringing NOVA-9 online';
      $('#bootSub').textContent = b.status === 'error' ? b.error : b.status === 'building'
        ? 'The first run builds the box image. It takes a minute or two, and later starts take seconds.'
        : 'Generating every level from your seed.';
      $('#bootRetry').hidden = b.status !== 'error';
      const log = $('#bootLog');
      log.textContent = b.log.join('\n');
      log.scrollTop = log.scrollHeight;
      setTimeout(tick, 1000);
    };
    tick();
  });
}
$('#bootRetry').onclick = () => api('/api/box/reset', {});

async function init() {
  applyPrefs();
  await load();
  sel = Math.min(S.progress.unlocked, LAST());
  render();
  emptyState();
  await waitForBox();
  select(sel);
}
init();
