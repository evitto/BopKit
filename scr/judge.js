// Timing windows, score, combo, lives. Judgments are data: the last one is the miss window.
export class Judge {
  constructor(notes, cfg, hooks = {}) {
    this.notes = notes;
    this.hooks = hooks;
    this.rules = cfg.rules || {};
    this.js = [...cfg.judgments].sort((a, b) => a.ms - b.ms);
    this.missJ = this.js[this.js.length - 1];
    this.win = this.missJ.ms / 1000;
    this.holds = {};
    this.s = {
      score: 0, combo: 0, maxCombo: 0, lives: this.rules.lives || 0, failed: false, last: null,
      counts: Object.fromEntries(this.js.map(j => [j.name, 0])),
    };
  }
  mult() {
    return this.rules.comboBonus ? Math.min(2, 1 + Math.floor(this.s.combo / 10) * 0.1) : 1;
  }
  lose(j, n, t) {
    const s = this.s;
    s.combo = 0;
    s.last = { name: j.name, at: t };
    this.hooks.onMiss?.(n, s);
    if (this.rules.lives > 0 && --s.lives <= 0) s.failed = true;
  }
  miss(n, t) {
    n.done = true;
    this.s.counts[this.missJ.name]++;
    this.lose(this.missJ, n, t);
  }
  hit(n, j, t) {
    const s = this.s;
    n.done = true;
    s.counts[j.name]++;
    if (j.score > 0) {
      s.combo++;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.score += Math.round(j.score * this.mult());
      s.last = { name: j.name, at: t };
      this.hooks.onHit?.(n, j, s);
      if (n.type === 'hold') { n.holding = true; this.holds[n.lane] = n; }
    } else this.lose(j, n, t);
  }
  press(lane, t) {
    for (const n of this.notes) {
      if (n.done || n.lane !== lane) continue;
      if (n.time - t > this.win) break;
      const ms = Math.abs(t - n.time) * 1000;
      this.hit(n, this.js.find(j => ms <= j.ms), t);
      return;
    }
  }
  release(lane, t) {
    const h = this.holds[lane];
    if (!h) return;
    h.holding = false;
    delete this.holds[lane];
    if (t < h.end - 0.12) { this.s.counts[this.missJ.name]++; this.lose(this.missJ, h, t); }
  }
  update(now) {
    for (const n of this.notes) {
      if (n.done) continue;
      if (n.time > now + 1) break;
      if (n.time + this.win < now) this.miss(n, now);
    }
    for (const l in this.holds) {
      const h = this.holds[l];
      if (now >= h.end) { h.holding = false; delete this.holds[l]; }
    }
  }
  finished() {
    return this.notes.every(n => n.done) && !Object.keys(this.holds).length;
  }
}
