// Player progress, persisted to one JSON file.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { HINT_COST, LAST, levelValue } from './levels.mjs';

const fresh = () => ({ unlocked: 0, solved: {}, hints: {}, started: {}, days: [] });
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

export class Progress {
  constructor(file) {
    this.file = file;
    try { this.d = { ...fresh(), ...JSON.parse(readFileSync(file, 'utf8')) }; } catch { this.d = fresh(); }
  }

  save() {
    writeFileSync(this.file + '.tmp', JSON.stringify(this.d, null, 1));
    renameSync(this.file + '.tmp', this.file);
  }

  reset() { this.d = fresh(); this.save(); }

  start(n) {
    if (n <= this.d.unlocked && !this.d.started[n]) { this.d.started[n] = Date.now(); this.save(); }
  }

  hintsUsed(n) { return this.d.hints[n] || 0; }

  /** Reveal hint tier t (0-based). Tiers unlock in order. Returns false if out of order. */
  useHint(n, t) {
    const used = this.hintsUsed(n);
    if (t > used) return false;
    if (t === used) { this.d.hints[n] = used + 1; this.save(); }
    return true;
  }

  pointsFor(n) {
    const solvedBefore = this.d.solved[n];
    if (solvedBefore) return solvedBefore.points;
    const cost = HINT_COST.slice(0, this.hintsUsed(n)).reduce((a, b) => a + b, 0);
    return Math.round(levelValue(n) * (1 - cost));
  }

  /** Records a solve of level n (found lvl n+1's password). Returns {first, points}. */
  solve(n) {
    if (this.d.solved[n]) return { first: false, points: this.d.solved[n].points };
    const now = Date.now();
    const points = this.pointsFor(n);
    this.d.solved[n] = { at: now, ms: this.d.started[n] ? now - this.d.started[n] : null, points, hints: this.hintsUsed(n) };
    this.d.unlocked = Math.min(LAST, Math.max(this.d.unlocked, n + 1));
    if (!this.d.days.includes(today())) this.d.days.push(today());
    this.save();
    return { first: true, points };
  }

  get score() { return Object.values(this.d.solved).reduce((a, s) => a + s.points, 0); }

  get streak() {
    const days = new Set(this.d.days);
    const d = new Date();
    if (!days.has(d.toLocaleDateString('en-CA'))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (days.has(d.toLocaleDateString('en-CA'))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  view() {
    return { unlocked: this.d.unlocked, solved: this.d.solved, hints: this.d.hints, started: this.d.started, score: this.score, streak: this.streak };
  }
}
