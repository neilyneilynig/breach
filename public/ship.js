// Cutaway schematic of the NOVA-9. Every compartment lights up as you breach it.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const HULL = 'M70 92 L130 78 L560 66 Q650 84 684 130 Q650 176 560 194 L130 182 L70 168 Z';

export function shipStats(S) {
  const last = S.rings.total - 1;
  const tiers = S.rings.tiers.filter((t) => t.from < last).map((t) => {
    const total = t.to - t.from + 1;
    let done = 0;
    for (let n = t.from; n <= t.to; n++) if (S.rings.solved[n]) done++;
    return { ...t, total, done };
  });
  const cats = S.ctf.cats.map((c) => {
    const list = S.ctf.challenges.filter((x) => x.cat === c.id);
    return { ...c, total: list.length, done: list.filter((x) => S.ctf.solved[x.id]).length };
  });
  return { tiers, cats, coreOpen: S.rings.unlocked >= last };
}

export function shipSummary(S) {
  const { tiers, cats, coreOpen } = shipStats(S);
  const done = tiers.reduce((a, t) => a + t.done, 0) + cats.reduce((a, c) => a + c.done, 0) + (coreOpen ? 1 : 0);
  const total = tiers.reduce((a, t) => a + t.total, 0) + cats.reduce((a, c) => a + c.total, 0) + 1;
  const pct = Math.round((done / total) * 100);
  const bars = [['Systems online', pct], ['Hull integrity', Math.min(100, 20 + Math.round(pct * 0.8))], ['Reactor', coreOpen ? 100 : Math.round(pct / 2)]];
  return bars.map(([n, v]) => `<div class="meter"><span>${n}</span><i><b style="width:${v}%"></b></i><em>${v}%</em></div>`).join('');
}

const stars = (() => {
  let s = 7, r = () => (s = (s * 16807) % 2147483647) / 2147483647, o = '';
  for (let i = 0; i < 70; i++) o += `<circle class="sh-star" style="animation-delay:${(r() * 4).toFixed(1)}s" cx="${(r() * 700).toFixed(0)}" cy="${(r() * 240).toFixed(0)}" r="${(r() * 1.1 + 0.3).toFixed(1)}"/>`;
  return o;
})();

export function renderShip(svg, S) {
  const { tiers, cats, coreOpen } = shipStats(S);
  let h = `${stars}<defs><clipPath id="hullClip"><path d="${HULL}"/></clipPath>
    <linearGradient id="flame" x1="1" x2="0"><stop offset="0" stop-color="#ffb547"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></linearGradient></defs>`;

  for (const y of [102, 130, 158]) {
    h += `<rect class="sh-nozzle" x="40" y="${y - 10}" width="34" height="20" rx="3"/>
      <polygon class="sh-flame" points="42,${y - 8} -6,${y} 42,${y + 8}" fill="url(#flame)"/>`;
  }
  h += `<path class="sh-hull" d="${HULL}"/><g clip-path="url(#hullClip)">`;

  const cols = 3, pw = 54, ph = 36;
  cats.forEach((c, i) => {
    const x = 138 + (i % cols) * (pw + 4), y = 96 + Math.floor(i / cols) * (ph + 6), f = c.total ? c.done / c.total : 0;
    h += `<g class="sh-part" data-wing="ctf"><title>${esc(c.name)}: ${c.done} of ${c.total} captured</title>
      <rect class="sh-pod" x="${x}" y="${y}" width="${pw}" height="${ph}" rx="4"/>
      <rect class="sh-fill" x="${x}" y="${y + ph * (1 - f)}" width="${pw}" height="${ph * f}" rx="4"/>
      <text class="sh-lbl sm" x="${x + pw / 2}" y="${y + ph / 2 + 3}">${esc(c.name)}</text></g>`;
  });

  h += `<g class="sh-part" data-wing="rings"><title>The vault core (${coreOpen ? 'breached' : 'locked'})</title>
    <circle class="sh-reactor ${coreOpen ? 'on' : ''}" cx="338" cy="130" r="26"/>
    <circle class="sh-reactor-in ${coreOpen ? 'on' : ''}" cx="338" cy="130" r="12"/>
    <text class="sh-lbl" x="338" y="134">CORE</text></g>`;

  tiers.forEach((t, i) => {
    const y = 88 + i * 26, f = t.done / t.total;
    h += `<g class="sh-part" data-wing="rings"><title>${esc(t.name)}: ${t.done} of ${t.total} rings breached</title>
      <rect class="sh-bay" x="392" y="${y}" width="150" height="20" rx="3"/>
      <rect class="sh-fill" x="392" y="${y}" width="${150 * f}" height="20" rx="3"/>
      <text class="sh-lbl left" x="398" y="${y + 14}">${esc(t.name)}</text>
      <text class="sh-lbl right" x="536" y="${y + 14}">${t.done}/${t.total}</text></g>`;
  });

  const solvedAll = tiers.reduce((a, t) => a + t.done, 0) + cats.reduce((a, c) => a + c.done, 0);
  const totalAll = tiers.reduce((a, t) => a + t.total, 0) + cats.reduce((a, c) => a + c.total, 0);
  for (let i = 0; i < 20; i++) h += `<rect class="sh-win ${i < Math.round((solvedAll / totalAll) * 20) ? 'on' : ''}" x="${390 + i * 7.5}" y="73" width="4" height="3" rx="1"/>`;
  h += `<path class="sh-glass" d="M572 78 Q640 92 668 130 Q640 168 572 182 Z"/>
    <path class="sh-glass-line" d="M600 98 Q636 112 650 130"/>`;
  h += `</g><path class="sh-outline" d="${HULL}"/>
    <line class="sh-bulk" x1="296" y1="76" x2="296" y2="186"/><line class="sh-bulk" x1="378" y1="72" x2="378" y2="188"/><line class="sh-bulk" x1="556" y1="66" x2="556" y2="194"/>`;

  const label = (x, text) => `<text class="sh-cap" x="${x}" y="226">${text}</text>`;
  h += label(106, 'ENGINES') + label(212, 'CTF BAY') + label(338, 'VAULT CORE') + label(467, 'THE RINGS') + label(620, 'BRIDGE');
  h += `<g class="sh-shuttle"><path d="M470 40 L500 34 L512 40 L500 46 Z" fill="#1c2740" stroke="#3a4c78"/><rect x="478" y="38" width="10" height="4" fill="#7fe3ff" opacity=".8"/><title>Shuttle, docked and waiting</title></g>
    <line class="sh-ant" x1="620" y1="72" x2="620" y2="46"/><circle class="sh-ant-dot" cx="620" cy="44" r="3"/>`;
  svg.innerHTML = h;
}
