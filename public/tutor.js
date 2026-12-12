// The tutor drawer: a guided coach for the current target, a searchable cheat sheet,
// and a quiz that earns rank. Everything is derived from TURO's lesson table.
import { LESSONS, EXAMPLES, toolOf } from '/turo.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const RANKS = [[0, 'Recruit'], [30, 'Cadet'], [100, 'Technician'], [250, 'Operator'], [500, 'Engineer'], [900, 'Hacker'], [1500, 'Station Master']];
const STEPS = [
  ['read', 'Read the goal twice. Note the exact file, user or port it names.'],
  ['look', 'Look around: `ls -la` shows everything, including hidden files.'],
  ['type', 'Identify it: `file <name>` tells you what kind of data you have.'],
  ['tool', 'Pick a tool from the cards below and try it on a small piece first.'],
  ['check', 'Check the output against the goal before you paste it in.'],
];
const SOCRATIC = [
  'What does the goal say the answer looks like? A line, a token, 32 bytes?',
  'What kind of file is it? Text, binary, archive? Run `file` and see.',
  'Could you narrow the search first? Fewer candidates means less to read.',
  'Is the output too long? Pipe it into `head`, `wc -l` or `grep`.',
  'Has anything been encoded or compressed? Undo it one layer at a time.',
  'Have you read the manual? `man <command>` or `<command> --help`.',
];

export function initTutor(root, api) {
  const store = JSON.parse(localStorage.getItem('breach.tutor') || '{}');
  store.xp ||= 0; store.ok ||= 0; store.total ||= 0; store.steps ||= {}; store.best ||= 0;
  const save = () => localStorage.setItem('breach.tutor', JSON.stringify(store));
  let tab = 'coach', q = null, streak = 0, filter = '', sIdx = 0;

  root.innerHTML = `<header><div><b>TURO tutor</b><span class="rank" id="tRank"></span></div><button type="button" id="tClose" aria-label="Close tutor">×</button></header>
    <nav class="t-tabs" role="tablist"><button data-tab="coach">Coach</button><button data-tab="sheet">Cheat sheet</button><button data-tab="quiz">Quiz</button></nav>
    <div class="t-body" id="tBody"></div>`;
  const body = root.querySelector('#tBody');

  const rank = () => { let r = RANKS[0], next = null; for (let i = 0; i < RANKS.length; i++) if (store.xp >= RANKS[i][0]) { r = RANKS[i]; next = RANKS[i + 1]; } return { name: r[1], next }; };
  function head() {
    const r = rank();
    root.querySelector('#tRank').textContent = `${r.name} · ${store.xp} XP${r.next ? ` · ${r.next[0] - store.xp} to ${r.next[1]}` : ''}`;
    for (const b of root.querySelectorAll('.t-tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  }

  const card = (tool) => `<div class="t-card"><div><code>${esc(tool)}</code> <span>${fmt(LESSONS[tool])}</span></div>
    ${EXAMPLES[tool] ? `<div class="t-ex"><code>${esc(EXAMPLES[tool])}</code><button type="button" data-try="${esc(EXAMPLES[tool])}">Type it</button></div>` : ''}</div>`;

  function coach() {
    const c = api.context();
    if (!c) return '<p class="muted">Pick a ring or challenge and I will coach you through it.</p>';
    const done = store.steps[c.key] || [];
    const tools = [...new Set((c.cmds || []).map(toolOf))].filter((x) => LESSONS[x]);
    return `<h3>${esc(c.title)}</h3>
      <p class="muted small">Work through this checklist. It is the same routine experienced players use on every puzzle.</p>
      <ul class="t-steps">${STEPS.map(([id, text]) => `<li><label><input type="checkbox" data-step="${id}" ${done.includes(id) ? 'checked' : ''}> <span>${fmt(text)}</span></label></li>`).join('')}</ul>
      <h3>Tools for this one</h3>
      ${tools.length ? tools.map(card).join('') : '<p class="muted small">No new tools here. This one is about thinking, not typing.</p>'}
      <h3>Feeling stuck?</h3>
      <div class="t-ask"><p id="tAsk">${fmt(SOCRATIC[sIdx % SOCRATIC.length])}</p><button type="button" id="tAnother">Another question</button></div>
      <p class="muted small">Still nothing? Use the hint buttons in the briefing. They cost points, but the first one is cheap.</p>`;
  }

  function sheet() {
    const list = Object.keys(LESSONS).filter((k) => !filter || k.includes(filter) || LESSONS[k].toLowerCase().includes(filter)).sort();
    return `<input id="tFind" class="t-find" placeholder="Search tools, e.g. archive, port, decode" value="${esc(filter)}" spellcheck="false" autocomplete="off">
      ${list.map(card).join('') || '<p class="muted">Nothing matches. Try a different word.</p>'}`;
  }

  function makeQuestion() {
    const known = api.pool().filter((t) => LESSONS[t]);
    const pool = known.length >= 4 ? known : Object.keys(LESSONS);
    const t = pick(pool);
    const kind = Math.random() < 0.5 ? 'which' : 'what';
    const others = shuffle(Object.keys(LESSONS).filter((x) => x !== t)).slice(0, 3);
    const first = LESSONS[t].split(/\.\s/)[0].replace(/\.$/, '');
    if (kind === 'which') return { text: /^(a|an|the)\s/i.test(first) || /^netcat/.test(first) ? `Which tool is ${first.replace(/^(\w)/, (m) => m.toLowerCase())}?` : `Which tool ${first.replace(/^(\w)/, (m) => m.toLowerCase())}?`, opts: shuffle([t, ...others]), answer: t, label: (o) => `\`${o}\``, why: `\`${t}\` ${LESSONS[t]}` };
    return { text: `What does \`${t}\` do?`, opts: shuffle([t, ...others]), answer: t, label: (o) => LESSONS[o].split(/\.\s/)[0].replace(/\.$/, '').replace(/^(\w)/, (m) => m.toUpperCase()), why: `\`${t}\` ${LESSONS[t]}` };
  }
  function quiz() {
    if (!q) q = makeQuestion();
    const acc = store.total ? Math.round((store.ok / store.total) * 100) : 0;
    return `<p class="muted small">Quick questions on the tools you have met. Each right answer earns XP, and a streak earns more. Accuracy ${acc}%, best streak ${store.best}.</p>
      <div class="t-q"><p class="t-qt">${fmt(q.text)}</p>
      ${q.opts.map((o) => `<button type="button" class="t-opt ${q.picked ? (o === q.answer ? 'right' : o === q.picked ? 'wrong' : '') : ''}" data-opt="${esc(o)}" ${q.picked ? 'disabled' : ''}>${fmt(q.label(o))}</button>`).join('')}
      ${q.picked ? `<p class="t-why ${q.picked === q.answer ? 'good' : 'bad'}">${q.picked === q.answer ? `Correct! +${q.gain} XP. ` : 'Not quite. '}${fmt(q.why)}</p><button type="button" id="tNext" class="go">Next question</button>` : ''}</div>`;
  }

  function render() {
    head();
    body.innerHTML = tab === 'coach' ? coach() : tab === 'sheet' ? sheet() : quiz();
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'tClose') api.close();
    else if (b.dataset.tab) { tab = b.dataset.tab; render(); }
    else if (b.dataset.try) api.type(b.dataset.try);
    else if (b.id === 'tAnother') { sIdx++; root.querySelector('#tAsk').innerHTML = fmt(SOCRATIC[sIdx % SOCRATIC.length]); }
    else if (b.id === 'tNext') { q = makeQuestion(); render(); }
    else if (b.dataset.opt !== undefined && !q.picked) {
      q.picked = b.dataset.opt; store.total++;
      if (q.picked === q.answer) { streak++; store.ok++; q.gain = 5 + Math.min(streak, 5) * 2; store.xp += q.gain; store.best = Math.max(store.best, streak); api.onCorrect?.(streak); }
      else streak = 0;
      save(); render();
    }
  });
  root.addEventListener('change', (e) => {
    const s = e.target.dataset?.step; if (!s) return;
    const k = api.context()?.key; if (!k) return;
    const a = new Set(store.steps[k] || []); e.target.checked ? a.add(s) : a.delete(s);
    store.steps[k] = [...a]; save();
  });
  root.addEventListener('input', (e) => {
    if (e.target.id !== 'tFind') return;
    filter = e.target.value.trim().toLowerCase();
    const pos = e.target.selectionStart; render();
    const f = root.querySelector('#tFind'); f.focus(); f.setSelectionRange(pos, pos);
  });

  return {
    open: (t) => { if (t) tab = t; root.hidden = false; render(); },
    close: () => { root.hidden = true; },
    refresh: () => { if (!root.hidden && tab === 'coach') render(); },
    toggle: () => { root.hidden = !root.hidden; if (!root.hidden) render(); },
    isOpen: () => !root.hidden,
    award: (xp) => { store.xp += xp; save(); if (!root.hidden) head(); },
  };
}
