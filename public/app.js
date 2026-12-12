import { Terminal } from '/vendor/xterm.mjs';
import { FitAddon } from '/vendor/addon-fit.mjs';
import { WebglAddon } from '/vendor/addon-webgl.mjs';
import { renderShip, shipSummary } from '/ship.js';
import { initTuro, toolOf } from '/turo.js';
import { initTutor } from '/tutor.js';

const turo = initTuro(document.getElementById('turo'));

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
const pad = (n) => String(n).padStart(2, '0');
const clock = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const sentence = (s) => s.charAt(0) + s.slice(1).toLowerCase();

let S = null;              // server state
let wing = 'rings';        // 'rings' | 'ctf'
let selRing = 0;
let selChal = null;        // ctf challenge id
const shells = [];
let active = null;
const prefs = Object.assign({ crt: true, sound: true, turo: true }, JSON.parse(localStorage.getItem('breach.prefs') || '{}'));

async function api(path, bodyObj) {
  const r = await fetch(path, bodyObj === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyObj) });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const load = async () => { S = (await api('/api/state')).data; };
const ringMeta = (n) => S.rings.levels.find((l) => l.n === n);
const chalMeta = (id) => S.ctf.challenges.find((c) => c.id === id);
const LAST = () => S.rings.total - 1;
const TOTAL = () => LAST() + S.ctf.challenges.length;
const solvedCount = () => Object.keys(S.rings.solved).length + Object.keys(S.ctf.solved).length;

// ------------------------------------------------------------------ sound + toast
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
const sfxGood = () => beep([[523, .1, 'triangle', .07], [659, .1, 'triangle', .07], [784, .1, 'triangle', .07], [1047, .35, 'triangle', .08]]);
const sfxBad = () => beep([[180, .16, 'sawtooth', .045], [120, .28, 'sawtooth', .045]]);

function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = msg;
  $('#toasts').append(el);
  setTimeout(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, 3600);
}

// ------------------------------------------------------------------ station map (rings)
const RINGS = [
  { from: 0, to: 9, r0: 84, r1: 97 }, { from: 10, to: 15, r0: 69, r1: 81 },
  { from: 16, to: 22, r0: 54, r1: 66 }, { from: 23, to: 29, r0: 39, r1: 51 },
];
const CORE_R = 30;
const pt = (r, a) => [100 + r * Math.cos((a * Math.PI) / 180), 100 + r * Math.sin((a * Math.PI) / 180)].map((v) => +v.toFixed(2));
function sector(r0, r1, a0, a1) {
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  const big = a1 - a0 > 180 ? 1 : 0;
  return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
}
const ringStatus = (n) => {
  const s = S.rings.solved[n];
  if (s) return `solved${s.ms ? ` in ${clock(s.ms)}` : ''}, ${s.points} points`;
  if (n === S.rings.unlocked) return 'you are here';
  return 'locked';
};
function renderMap(svg, big) {
  const u = S.rings.unlocked, solved = S.rings.solved;
  let h = '';
  for (let a = 0; a < 360; a += 5) { const [x0, y0] = pt(98.6, a), [x1, y1] = pt(a % 45 === 0 ? 103 : 100.4, a); h += `<line class="tick" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`; }
  for (const a of [45, 135, 225, 315]) { const [x0, y0] = pt(CORE_R + 1, a), [x1, y1] = pt(97, a); h += `<line class="spoke" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`; }
  for (const ring of RINGS) {
    const m = ring.to - ring.from + 1, span = 360 / m, gap = (1.8 / ((ring.r0 + ring.r1) / 2)) * (180 / Math.PI);
    for (let i = 0; i < m; i++) {
      const n = ring.from + i, a0 = -90 + i * span + gap / 2, a1 = -90 + (i + 1) * span - gap / 2;
      const cls = ['seg', solved[n] ? 'breached' : n === u ? 'current' : '', n <= u ? 'open' : '', n === selRing ? 'selected' : ''].join(' ');
      h += `<path class="${cls}" data-n="${n}" d="${sector(ring.r0, ring.r1, a0, a1)}"><title>Ring ${n}: ${esc(S.rings.names[n])} (${ringStatus(n)})</title></path>`;
      if (big) { const [x, y] = pt((ring.r0 + ring.r1) / 2, (a0 + a1) / 2); h += `<text class="seg-num ${solved[n] ? 'on' : n === u ? 'cur' : ''}" x="${x}" y="${y}">${n}</text>`; }
    }
  }
  const coreOpen = u >= LAST();
  h += `<circle class="core ${coreOpen ? 'open' : ''} ${selRing === LAST() ? 'selected' : ''}" data-n="${LAST()}" cx="100" cy="100" r="${CORE_R}"><title>The vault core (${coreOpen ? 'breached' : 'locked'})</title></circle>`;
  if (big) h += `<text class="seg-num ${coreOpen ? 'on' : ''}" x="100" y="100" style="font-size:6px">CORE</text>`;
  svg.innerHTML = h;
}
function pulseBreach(n) { for (const svg of [$('#miniMap'), $('#bigMap')]) svg.querySelector(`.seg[data-n="${n}"]`)?.classList.add('just'); }
function renderLegend() {
  $('#legend').innerHTML = S.rings.tiers.map((t) => {
    const ids = Array.from({ length: t.to - t.from + 1 }, (_, i) => t.from + i);
    const done = t.id === 'core' ? (S.rings.unlocked >= LAST() ? 1 : 0) : ids.filter((n) => S.rings.solved[n]).length;
    return `<li class="${done === ids.length ? 'done' : ''}"><span>${sentence(t.name)}</span><span>${done} of ${ids.length}</span></li>`;
  }).join('');
}
function toggleMap(show = $('#mapOverlay').hidden) {
  $('#mapOverlay').hidden = !show;
  if (show) { renderMap($('#bigMap'), true); renderLegend(); $('#mapClose').focus(); } else active?.term?.focus();
}

// ------------------------------------------------------------------ hint list (shared)
function hintList(wingId, item, value, revealed) {
  return Array.from({ length: item.hintCount }, (_, i) => {
    if (i < revealed.length) return `<li><p>${md(revealed[i])}</p></li>`;
    const cost = Math.round(value * S.hintCost[i]);
    const next = i === revealed.length;
    return `<li class="${next ? '' : 'locked'}"><button type="button" data-hint="${i}" ${next ? '' : 'disabled'}>Show hint ${i + 1}<span>costs ${cost} points</span></button></li>`;
  }).join('');
}

// ------------------------------------------------------------------ rings brief
function renderLevel() {
  const n = selRing, L = ringMeta(n);
  if (!L) return;
  const tier = S.rings.tiers.find((t) => n >= t.from && n <= t.to);
  const head = `<header class="lv-head"><div class="lv-num">${pad(n)}</div><h1>${esc(L.name)}</h1>
    <div class="lv-meta">${n === LAST() ? 'The vault core' : `${sentence(tier.name)} ring, worth ${L.value} points`}</div></header>`;
  const story = `<p class="story">${md(L.story)}</p><p class="goal">${md(L.goal)}</p>`;
  if (n === LAST()) {
    const solved = Object.values(S.rings.solved);
    const time = solved.reduce((a, s) => a + (s.ms || 0), 0);
    $('#level').innerHTML = `${head}${story}<div class="finale"><p>All rings breached. Ring time <strong>${clock(time)}</strong>.</p></div>`;
    return;
  }
  turo.setTools(L.cmds, `ring${n}`); tutor.refresh();
  const solved = S.rings.solved[n];
  $('#level').innerHTML = `${head}${story}
    <h2>Commands you may need</h2>
    <ul class="cmds">${L.cmds.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    <form class="key" id="ringForm" data-wing="rings" autocomplete="off">
      <label for="ringIn">Password for lvl${n + 1}</label>
      <div class="row"><input id="ringIn" class="keyin" spellcheck="false" autocapitalize="off" placeholder="paste it here">
        <button class="go" type="submit">Unlock lvl${n + 1}</button></div>
      <p class="msg keymsg">${solved ? 'Already unlocked. You can still check a password here.' : ''}</p>
      <p class="clock" id="ringClock"></p>
    </form>
    ${L.hintCount ? `<h2>Hints</h2><ul class="hints" data-kind="rings">${hintList('rings', L, L.value, L.hints)}</ul>` : ''}`;
  tickClock();
}

// ------------------------------------------------------------------ ctf board + challenge
function renderBoard() {
  const byCat = (id) => S.ctf.challenges.filter((c) => c.cat === id).sort((a, b) => a.value - b.value);
  $('#board').innerHTML = S.ctf.cats.map((cat) => {
    const cells = byCat(cat.id).map((c) => {
      const solved = S.ctf.solved[c.id];
      return `<button class="cell ${solved ? 'solved' : ''} ${c.id === selChal ? 'selected' : ''}" data-id="${c.id}" title="${esc(c.title)}">
        <span class="val">${solved ? '✓' : c.value}</span><span class="cell-title">${esc(c.title)}</span></button>`;
    }).join('');
    return `<div class="board-row"><div class="cat"><b>${esc(cat.name)}</b><span>${esc(cat.blurb)}</span></div><div class="cells">${cells}</div></div>`;
  }).join('');
}
function renderChallenge() {
  const c = selChal && chalMeta(selChal);
  if (c) { turo.setTools(c.cmds, c.id); tutor.refresh(); }
  if (!c) { $('#challenge').innerHTML = `<p class="pick-hint muted">Pick a challenge from the board above to see its brief and submit a flag.</p>`; return; }
  const solved = S.ctf.solved[c.id];
  const cat = S.ctf.cats.find((x) => x.id === c.cat);
  $('#challenge').innerHTML = `
    <header class="ch-head"><div class="ch-cat">${esc(cat.name)} · ${c.value} pts</div><h1>${esc(c.title)}</h1></header>
    <p class="story">${md(c.story)}</p><p class="goal">${md(c.prompt)}</p>
    <h2>Commands you may need</h2>
    <ul class="cmds">${c.cmds.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <form class="key ${solved ? 'granted' : ''}" id="chalForm" data-wing="ctf" autocomplete="off">
      <label for="chalIn">Flag</label>
      <div class="row"><input id="chalIn" class="keyin" spellcheck="false" autocapitalize="off" placeholder="BREACH{...}" ${solved ? 'value="' + esc('BREACH{ captured }') + '"' : ''}>
        <button class="go" type="submit">Submit flag</button></div>
      <p class="msg keymsg">${solved ? `Captured for ${solved.points} points.` : ''}</p>
      <p class="clock" id="chalClock"></p>
    </form>
    <h2>Hints</h2><ul class="hints" data-kind="ctf">${hintList('ctf', c, c.value, c.hints)}</ul>`;
  tickClock();
}

// ------------------------------------------------------------------ clocks
function tickClock() {
  if (!S) return;
  if (wing === 'rings') {
    const el = $('#ringClock'); if (!el) return;
    const s = S.rings.solved[selRing], st = S.rings.started[selRing];
    el.textContent = s ? `Solved${s.ms ? ` in ${clock(s.ms)}` : ''} for ${s.points} points${s.hints ? `, ${plural(s.hints, 'hint')} used` : ''}.` : st ? `On this ring for ${clock(Date.now() - st)}.` : '';
  } else {
    const el = $('#chalClock'); if (!el || !selChal) return;
    const s = S.ctf.solved[selChal], st = S.ctf.started[selChal];
    el.textContent = s ? `Captured${s.ms ? ` in ${clock(s.ms)}` : ''}${s.hints ? `, ${plural(s.hints, 'hint')} used` : ''}.` : st ? `Working for ${clock(Date.now() - st)}.` : '';
  }
}
setInterval(tickClock, 1000);

// ------------------------------------------------------------------ stats + wings
function renderStats() {
  $('#stScore').textContent = S.score.toLocaleString();
  $('#stSolved').textContent = `${solvedCount()} of ${TOTAL()}`;
  $('#stStreak').textContent = plural(S.streak, 'day');
  $('#wProgRings').textContent = `${Object.keys(S.rings.solved).length}/${LAST()}`;
  $('#wProgCtf').textContent = `${Object.keys(S.ctf.solved).length}/${S.ctf.challenges.length}`;
}

function renderWing() {
  $('#ringsPane').hidden = wing !== 'rings';
  $('#ctfPane').hidden = wing !== 'ctf';
  $('#mapBtn').hidden = wing !== 'rings';
  for (const b of document.querySelectorAll('#wingTabs button')) b.setAttribute('aria-selected', String(b.dataset.wing === wing));
  for (const s of shells) { const on = s.wing === wing; s.tab.classList.toggle('hide', !on); }
  if (wing === 'rings') renderLevel(); else { renderBoard(); renderChallenge(); }
  // activate a shell belonging to this wing
  const mine = shells.filter((s) => s.wing === wing);
  activate(mine.includes(active) ? active : mine.at(-1) || null);
}

function render() {
  renderStats();
  if (wing === 'rings') { renderMap($('#miniMap'), false); renderLevel(); } else { renderBoard(); renderChallenge(); }
  if (!$('#mapOverlay').hidden) { renderMap($('#bigMap'), true); renderLegend(); }
}

function switchWing(w) {
  if (w === wing) return;
  wing = w;
  renderStats();
  if (wing === 'rings') renderMap($('#miniMap'), false);
  renderWing();
  if (S.box.status === 'ready') { if (wing === 'ctf') { if (!selChal) selChal = firstUnsolvedChal(); ensureShell(); } else ensureShell(); }
}
$('#wingTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-wing]'); if (b) switchWing(b.dataset.wing); });

const firstUnsolvedChal = () => (S.ctf.challenges.find((c) => !S.ctf.solved[c.id]) || S.ctf.challenges[0])?.id;

// ------------------------------------------------------------------ selection
async function selectRing(n) {
  selRing = n; wing = 'rings';
  render(); renderWing();
  if (!S.rings.solved[n] && !S.rings.started[n]) { await api('/api/start', { level: n }); S.rings.started[n] = Date.now(); tickClock(); }
  if (S.box.status === 'ready') ensureShell();
}
async function selectChal(id) {
  selChal = id; wing = 'ctf';
  renderBoard(); renderChallenge(); renderStats();
  if (!S.ctf.solved[id] && !S.ctf.started[id]) { await api('/api/ctf/start', { id }); S.ctf.started[id] = Date.now(); tickClock(); }
  if (S.box.status === 'ready') ensureShell();
}

// ------------------------------------------------------------------ flag/password submit (delegated)
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('.key'); if (!form) return;
  e.preventDefault();
  const input = $('.keyin', form), msg = $('.keymsg', form), btn = $('.go', form);
  const guess = input.value.trim(); if (!guess) { input.focus(); return; }
  btn.disabled = true;
  const isRing = form.dataset.wing === 'rings';
  const req = isRing ? ['/api/submit', { level: selRing, password: guess }] : ['/api/ctf/submit', { id: selChal, flag: guess }];
  const { status, data } = await api(...req);
  btn.disabled = false;
  form.classList.remove('denied', 'granted'); void form.offsetWidth;
  if (data.ok) {
    const wasNew = data.first; S = data.state;
    form.classList.add('granted'); msg.className = 'msg keymsg good';
    sfxGood(); renderStats(); if (wasNew) { turo.cheer(solvedCount()); tutor.award(isRing ? 15 : 25); }
    if (isRing) {
      const n = selRing;
      msg.textContent = wasNew ? `Access granted. lvl${n + 1} is yours, +${data.points} points.` : `Correct. That is lvl${n + 1}'s password.`;
      input.value = ''; renderMap($('#miniMap'), false);
      if (wasNew) { pulseBreach(n); setTimeout(() => { if (n + 1 === LAST()) showVictory('rings'); else selectRing(n + 1); }, 1500); }
    } else {
      msg.textContent = wasNew ? `Flag captured, +${data.points} points.` : 'Correct flag.';
      renderBoard();
      if (wasNew && Object.keys(S.ctf.solved).length === S.ctf.challenges.length) setTimeout(() => showVictory('ctf'), 700);
    }
  } else {
    form.classList.add('denied'); msg.className = 'msg keymsg bad';
    msg.textContent = status === 403 ? (isRing ? `That is not lvl${selRing + 1}'s password. Check for missing characters.` : 'Wrong flag. Keep at it.') : (data.error || 'Something went wrong.');
    sfxBad(); input.select(); turo.nudge();
  }
});

// hints (delegated)
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-hint]'); if (!b) return;
  const kind = b.closest('.hints')?.dataset.kind;
  b.disabled = true;
  const req = kind === 'ctf' ? ['/api/ctf/hint', { id: selChal, tier: +b.dataset.hint }] : ['/api/hint', { level: selRing, tier: +b.dataset.hint }];
  const { data } = await api(...req);
  if (data.state) { turo.hint(); S = data.state; if (kind === 'ctf') renderChallenge(); else renderLevel(); renderStats(); }
});

// board clicks
$('#board').addEventListener('click', (e) => { const c = e.target.closest('[data-id]'); if (c) selectChal(c.dataset.id); });

// ------------------------------------------------------------------ victory
function showVictory(w) {
  if (w === 'rings') {
    const solved = Object.values(S.rings.solved);
    $('#victoryKicker').textContent = 'Ring 30'; $('#victoryTitle').textContent = 'Core breached';
    $('#victoryStats').innerHTML = `All 30 rings breached. Score <strong>${S.score.toLocaleString()}</strong>, ${clock(solved.reduce((a, s) => a + (s.ms || 0), 0))} on the rings.`;
  } else {
    $('#victoryKicker').textContent = 'CTF Bay'; $('#victoryTitle').textContent = 'Bay cleared';
    $('#victoryStats').innerHTML = `Every flag captured. CTF score <strong>${S.ctf.score.toLocaleString()}</strong>.`;
  }
  $('#victory').hidden = false; $('#victoryClose').focus();
}
$('#victoryClose').onclick = () => { $('#victory').hidden = true; if (wing === 'rings') selectRing(LAST()); };

// ------------------------------------------------------------------ terminals
const THEME = {
  background: 'rgba(0,0,0,0)', foreground: '#ffc978', cursor: '#ffb547', cursorAccent: '#060a13', selectionBackground: 'rgba(127,227,255,0.28)',
  black: '#1c2740', red: '#ff5470', green: '#9be8a8', yellow: '#ffd27a', blue: '#7aa8ff', magenta: '#ff8bd8', cyan: '#7fe3ff', white: '#d6e2f5',
  brightBlack: '#6a7a9c', brightRed: '#ff7a8f', brightGreen: '#bff5c8', brightYellow: '#ffe3a8', brightBlue: '#a6c4ff', brightMagenta: '#ffb3e6', brightCyan: '#b5f0ff', brightWhite: '#ffffff',
};
let ctfSeq = 0;

class Shell {
  constructor(wingId, opts = {}) {
    this.wing = wingId;
    this.level = opts.level ?? null;
    this.user = wingId === 'ctf' ? 'ctf' : `lvl${this.level}`;
    this.label = wingId === 'ctf' ? `ctf@nova9${opts.seq > 1 ? ' #' + opts.seq : ''}` : `${this.user}@nova9`;
    this.dead = false;
    this.el = document.createElement('div'); this.el.className = 'screen boot-in'; $('#screens').append(this.el);
    this.tab = document.createElement('div'); this.tab.className = `tab ${wingId !== wing ? 'hide' : ''}`; this.tab.setAttribute('role', 'tab');
    this.tab.innerHTML = `<span class="who">${esc(this.label)}</span><button class="x" type="button" aria-label="Close ${esc(this.label)}">×</button>`;
    $('#tabs').insertBefore(this.tab, $('.add-wrap'));
    this.tab.addEventListener('click', (e) => (e.target.closest('.x') ? this.close() : activate(this)));
    shells.push(this); activate(this);

    const t = this.term = new Terminal({ fontFamily: '"JetBrains Mono", ui-monospace, monospace', fontSize: 14, lineHeight: 1.2, cursorBlink: true, cursorStyle: 'block', allowTransparency: true, scrollback: 5000, theme: THEME });
    this.fit = new FitAddon(); t.loadAddon(this.fit); t.open(this.el);
    try { const gl = new WebglAddon(); gl.onContextLoss(() => { gl.dispose(); this.el.classList.remove('gl'); }); t.loadAddon(gl); this.el.classList.add('gl'); } catch {}
    this.refit();
    t.onSelectionChange(() => { const s = t.getSelection(); if (s) navigator.clipboard?.writeText(s).catch(() => {}); });
    t.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown' || !e.ctrlKey) return true;
      if (e.shiftKey && e.code === 'KeyC') { navigator.clipboard?.writeText(t.getSelection()); return false; }
      if (e.code === 'KeyV') { navigator.clipboard?.readText().then((s) => t.paste(s)).catch(() => {}); return false; }
      return true;
    });
    t.onData((d) => { if (this.dead) { if (d === '\r') this.connect(); return; } this.send({ t: 'i', d }); });
    t.onResize(({ cols, rows }) => this.send({ t: 'r', c: cols, r: rows }));
    this.ro = new ResizeObserver(() => this.refit()); this.ro.observe(this.el);
    this.connect();
    setTimeout(() => this.el.classList.remove('boot-in'), 500);
  }
  refit() { if (this.term && this.el.classList.contains('on')) { try { this.fit.fit(); } catch {} } }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  connect() {
    this.dead = false; this.tab.classList.remove('dead');
    const q = this.wing === 'ctf' ? `wing=ctf` : `level=${this.level}`;
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/term?${q}&cols=${this.term.cols}&rows=${this.term.rows}`);
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (e) => {
      if (typeof e.data === 'string') { try { const m = JSON.parse(e.data); if (m.t === 'x') this.ended(m.msg); } catch {} return; }
      this.term.write(new Uint8Array(e.data));
    };
    ws.onclose = () => this.ended();
  }
  ended(msg) { if (this.dead || this.closing) return; this.dead = true; this.tab.classList.add('dead'); this.term.write(`\r\n\x1b[38;5;240m── ${msg || 'connection lost'}. Press Enter to reconnect. ──\x1b[0m\r\n`); }
  close() {
    this.closing = true; this.ws?.close(); this.ro.disconnect(); this.term.dispose(); this.el.remove(); this.tab.remove();
    shells.splice(shells.indexOf(this), 1);
    if (active === this) activate(shells.filter((s) => s.wing === wing).at(-1) || null);
    emptyState();
  }
}

function activate(s) {
  active = s;
  for (const x of shells) { x.el.classList.toggle('on', x === s); x.tab.setAttribute('aria-selected', String(x === s)); }
  if (s) requestAnimationFrame(() => { s.refit(); s.term?.refresh(0, s.term.rows - 1); s.term?.focus(); });
  emptyState();
}
function emptyState() {
  let e = $('#screens .empty');
  const mine = shells.filter((s) => s.wing === wing);
  if (mine.length) { e?.remove(); return; }
  if (!e) { e = document.createElement('div'); e.className = 'empty'; $('#screens').append(e); }
  e.innerHTML = S?.box?.status === 'ready'
    ? (wing === 'ctf' ? '<p>No terminal open.<br>Pick a challenge, or press + for a shell on the box.</p>' : '<p>No terminal open.<br>Pick a ring on the map, or press + to open a shell.</p>')
    : '<p>Waiting for NOVA-9…</p>';
}

// open (or focus) a shell for the current wing's current target
function ensureShell() {
  if (S.box.status !== 'ready') return;
  if (wing === 'ctf') {
    const s = shells.find((x) => x.wing === 'ctf');
    if (s) { activate(s); if (s.dead) s.connect(); return; }
    new Shell('ctf', { seq: ++ctfSeq });
  } else {
    const n = selRing;
    const s = shells.find((x) => x.wing === 'rings' && x.level === n);
    if (s) { activate(s); if (s.dead) s.connect(); return; }
    new Shell('rings', { level: n });
  }
}

// + button: context menu in rings, direct ctf shell in ctf
const menu = $('#shellMenu');
$('#addBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (S.box.status !== 'ready') return;
  if (wing === 'ctf') { new Shell('ctf', { seq: ++ctfSeq }); return; }
  if (!menu.hidden) { menu.hidden = true; return; }
  const users = Array.from({ length: S.rings.unlocked + 1 }, (_, n) => n).reverse();
  menu.innerHTML = '<p>Open a new shell as</p>' + users.map((n) => `<button type="button" data-n="${n}">lvl${n} <span class="muted">${esc(S.rings.names[n])}</span></button>`).join('');
  const r = $('#addBtn').getBoundingClientRect();
  menu.style.left = `${Math.min(r.left, innerWidth - 230)}px`; menu.style.top = `${r.bottom + 6}px`;
  menu.hidden = false; menu.querySelector('button')?.focus();
});
menu.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (!b) return; menu.hidden = true; if (S.box.status === 'ready') new Shell('rings', { level: +b.dataset.n }); });

// ------------------------------------------------------------------ settings
function applyPrefs() {
  document.body.classList.toggle('crt', prefs.crt);
  turo.enable(prefs.turo);
  $('#optTuro').checked = prefs.turo;
  $('#optCrt').checked = prefs.crt; $('#optSound').checked = prefs.sound;
  localStorage.setItem('breach.prefs', JSON.stringify(prefs));
}
$('#optCrt').onchange = (e) => { prefs.crt = e.target.checked; applyPrefs(); };
$('#optTuro').onchange = (e) => { prefs.turo = e.target.checked; applyPrefs(); };
$('#optSound').onchange = (e) => { prefs.sound = e.target.checked; applyPrefs(); };
$('#setBtn').addEventListener('click', (e) => { e.stopPropagation(); const pop = $('#settings'); pop.hidden = !pop.hidden; $('#setBtn').setAttribute('aria-expanded', String(!pop.hidden)); });
$('#resetBox').onclick = async () => {
  $('#settings').hidden = true;
  await api('/api/box/reset', {});
  for (const s of [...shells]) s.close();
  await load(); await waitForBox(); ensureShell();
};
const resetBtn = $('#resetProgress');
resetBtn.onclick = async () => {
  if (!resetBtn.classList.contains('armed')) { resetBtn.classList.add('armed'); resetBtn.textContent = 'Click again to erase everything'; setTimeout(() => { resetBtn.classList.remove('armed'); resetBtn.textContent = 'Erase my progress'; }, 4000); return; }
  S = (await api('/api/reset-progress', {})).data;
  resetBtn.classList.remove('armed'); resetBtn.textContent = 'Erase my progress'; $('#settings').hidden = true;
  for (const s of [...shells]) s.close();
  selChal = firstUnsolvedChal(); selectRing(0);
};

// ------------------------------------------------------------------ global keys / clicks
document.addEventListener('click', (e) => {
  if (!e.target.closest('#settings, #setBtn')) { $('#settings').hidden = true; $('#setBtn').setAttribute('aria-expanded', 'false'); }
  if (!e.target.closest('#shellMenu, #addBtn')) menu.hidden = true;
});
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest?.('input, textarea, .xterm');
  if (e.key === 'Escape') { if (!$('#mapOverlay').hidden) toggleMap(false); if (!$('#shipOverlay').hidden) toggleShip(false); if (tutor.isOpen()) tutor.close(); $('#settings').hidden = true; menu.hidden = true; if (e.target.classList?.contains('keyin')) active?.term?.focus(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.key === 'm' || e.key === 'M') && wing === 'rings') toggleMap();
  else if (e.key === 's' || e.key === 'S') toggleShip();
  else if (e.key === 't' || e.key === 'T') turo.tip();
  else if (e.key === 'l' || e.key === 'L') tutor.toggle();
  else if (e.key === '1') switchWing('rings');
  else if (e.key === '2') switchWing('ctf');
});
$('#mapBtn').onclick = () => toggleMap(true);
$('#markBtn').onclick = (e) => { e.preventDefault(); if (wing === 'rings') toggleMap(true); };
$('#miniWrap').onclick = () => toggleMap(true);
$('#mapClose').onclick = () => toggleMap(false);
$('#bigMap').addEventListener('click', (e) => { const t = e.target.closest('[data-n]'); if (t && +t.dataset.n <= S.rings.unlocked) { selectRing(+t.dataset.n); toggleMap(false); } });
$('#bigMap').addEventListener('mouseover', (e) => { const t = e.target.closest('[data-n]'); if (t) $('#mapTip').textContent = +t.dataset.n === LAST() ? 'The vault core' : `Ring ${t.dataset.n}: ${S.rings.names[t.dataset.n]}, ${ringStatus(+t.dataset.n)}`; });

// ------------------------------------------------------------------ tutor drawer
const tutor = initTutor($('#tutor'), {
  context: () => {
    if (!S) return null;
    if (wing === 'rings') { const L = ringMeta(selRing); return L && { key: `ring${selRing}`, title: `Ring ${selRing}: ${L.name}`, cmds: L.cmds }; }
    const c = selChal && chalMeta(selChal); return c && { key: c.id, title: c.title, cmds: c.cmds };
  },
  pool: () => {
    const out = new Set();
    for (const l of S.rings.levels) if (l.n <= S.rings.unlocked) (l.cmds || []).forEach((c) => out.add(toolOf(c)));
    for (const c of S.ctf.challenges) if (S.ctf.solved[c.id]) (c.cmds || []).forEach((x) => out.add(toolOf(x)));
    return [...out];
  },
  type: (text) => { if (active && !active.dead) { active.send({ t: 'i', d: text }); active.term.focus(); } else toast('Open a terminal first'); },
  close: () => { tutor.close(); active?.term?.focus(); },
  onCorrect: (n) => { if (n >= 3 && n % 3 === 0) turo.say(`${n} in a row! Your command-line brain is warming up.`, 'happy', 5000); },
});
$('#tutorBtn').onclick = () => tutor.toggle();

// ------------------------------------------------------------------ ship schematic
function toggleShip(show = $('#shipOverlay').hidden) {
  $('#shipOverlay').hidden = !show;
  if (show) { renderShip($('#shipSvg'), S); $('#shipStat').innerHTML = shipSummary(S); $('#shipClose').focus(); } else active?.term?.focus();
}
$('#shipBtn').onclick = () => toggleShip(true);
$('#shipClose').onclick = () => toggleShip(false);
$('#shipSvg').addEventListener('click', (e) => {
  const p = e.target.closest('[data-wing]'); if (!p) return;
  toggleShip(false); switchWing(p.dataset.wing);
});
$('#shipSvg').addEventListener('mouseover', (e) => {
  const p = e.target.closest('.sh-part'); if (p) $('#shipTip').textContent = p.querySelector('title').textContent;
});

// ------------------------------------------------------------------ boot
function waitForBox() {
  return new Promise((resolve) => {
    const tick = async () => {
      await load();
      const b = S.box;
      if (b.status === 'ready') { $('#boot').hidden = true; renderStats(); emptyState(); return resolve(); }
      $('#boot').hidden = false;
      $('#bootTitle').textContent = b.status === 'building' ? 'Building the NOVA-9 box' : b.status === 'error' ? 'NOVA-9 did not start' : 'Bringing NOVA-9 online';
      $('#bootSub').textContent = b.status === 'error' ? b.error : b.status === 'building' ? 'The first run builds the box image. It takes a minute or two.' : 'Generating every level and challenge from your seed.';
      $('#bootRetry').hidden = b.status !== 'error';
      const log = $('#bootLog'); log.textContent = b.log.join('\n'); log.scrollTop = log.scrollHeight;
      setTimeout(tick, 1000);
    };
    tick();
  });
}
$('#bootRetry').onclick = () => api('/api/box/reset', {});

async function init() {
  applyPrefs();
  await load();
  selRing = Math.min(S.rings.unlocked, LAST());
  selChal = firstUnsolvedChal();
  renderWing(); render(); emptyState();
  await waitForBox();
  if (wing === 'rings') selectRing(selRing); else selectChal(selChal);
}
init();
