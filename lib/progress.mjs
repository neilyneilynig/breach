// Player progress across every wing, persisted to one JSON file.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { HINT_COST, LAST as RINGS_LAST } from './levels.mjs';

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
const freshWing = () => ({ solved: {}, hints: {}, started: {} });
const fresh = () => ({ days: [], wings: { rings: { unlocked: 0, ...freshWing() }, ctf: freshWing() } });

/** Points left after revealing `hintsUsed` hints, each costing its HINT_COST fraction. */
export const pointsFor = (value, hintsUsed) =>
  Math.round(value * (1 - HINT_COST.slice(0, hintsUsed).reduce((a, b) => a + b, 0)));

export class Progress {
  constructor(file) {
    this.file = file;
    let raw = {};
    try { raw = JSON.parse(readFileSync(file, 'utf8')); } catch { /* fresh */ }
    this.d = this.#migrate(raw);
  }

  // Accept the old flat rings-only shape and lift it into wings.rings.
  #migrate(raw) {
    const d = fresh();
    if (Array.isArray(raw.days)) d.days = raw.days;
    if (raw.wings) {
      d.wings.rings = { ...d.wings.rings, ...raw.wings.rings };
      d.wings.ctf = { ...d.wings.ctf, ...raw.wings.ctf };
    } else if ('unlocked' in raw || 'solved' in raw) {
      d.wings.rings = { unlocked: raw.unlocked || 0, solved: raw.solved || {}, hints: raw.hints || {}, started: raw.started || {} };
    }
    return d;
  }

  save() {
    writeFileSync(this.file + '.tmp', JSON.stringify(this.d, null, 1));
    renameSync(this.file + '.tmp', this.file);
  }

  reset() { this.d = fresh(); this.save(); }

  w(wing) { return (this.d.wings[wing] ??= freshWing()); }
  ringsUnlocked() { return this.w('rings').unlocked ?? 0; }

  solvedEntry(wing, id) { return this.w(wing).solved[id]; }
  isSolved(wing, id) { return !!this.solvedEntry(wing, id); }
  hintsUsed(wing, id) { return this.w(wing).hints[id] || 0; }

  start(wing, id) {
    const w = this.w(wing);
    if (!w.solved[id] && !w.started[id]) { w.started[id] = Date.now(); this.save(); }
  }

  /** Reveal hint tier t (0-based), in order. Returns false if revealed out of order. */
  useHint(wing, id, t) {
    const used = this.hintsUsed(wing, id);
    if (t > used) return false;
    if (t === used) { this.w(wing).hints[id] = used + 1; this.save(); }
    return true;
  }

  /** Record a solve worth `points`. Returns {first, points}. Rings also unlocks the next level. */
  record(wing, id, points) {
    const w = this.w(wing);
    if (w.solved[id]) return { first: false, points: w.solved[id].points };
    const now = Date.now();
    w.solved[id] = { at: now, ms: w.started[id] ? now - w.started[id] : null, points, hints: this.hintsUsed(wing, id) };
    if (wing === 'rings') w.unlocked = Math.min(RINGS_LAST, Math.max(w.unlocked, Number(id) + 1));
    if (!this.d.days.includes(today())) this.d.days.push(today());
    this.save();
    return { first: true, points };
  }

  wingScore(wing) { return Object.values(this.w(wing).solved).reduce((a, s) => a + s.points, 0); }
  get score() { return Object.keys(this.d.wings).reduce((a, w) => a + this.wingScore(w), 0); }

  get streak() {
    const days = new Set(this.d.days);
    const d = new Date();
    if (!days.has(d.toLocaleDateString('en-CA'))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (days.has(d.toLocaleDateString('en-CA'))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  wingView(wing) {
    const w = this.w(wing);
    return { solved: w.solved, hints: w.hints, started: w.started, score: this.wingScore(wing), ...(wing === 'rings' ? { unlocked: w.unlocked } : {}) };
  }
}
