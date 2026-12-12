// Lane renderer. A game picks a renderer by "mode"; add new modes to `modes` below.
export class LaneRenderer {
  constructor(canvas, cfg) {
    this.c = canvas;
    this.x = canvas.getContext('2d');
    this.cfg = cfg;
    this.n = cfg.lanes.length;
    this.t = Object.assign({ bg: '#111', fg: '#eee' }, cfg.theme);
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() {
    const d = devicePixelRatio || 1, w = innerWidth, h = innerHeight;
    this.c.width = w * d; this.c.height = h * d;
    this.x.setTransform(d, 0, 0, d, 0, 0);
    this.w = w; this.h = h;
    this.laneW = Math.min(96, w / this.n);
    this.left = (w - this.laneW * this.n) / 2;
    const down = this.cfg.scroll !== 'up';
    this.hitY = h * (down ? 0.82 : 0.18);
    this.dir = down ? -1 : 1;
    this.pps = (h * 0.82 / 1.4) * (this.cfg.speed || 1); // pixels per second
  }
  laneAt(px) {
    const i = Math.floor((px - this.left) / this.laneW);
    return i >= 0 && i < this.n ? i : -1;
  }
  y(t, now) { return this.hitY + this.dir * (t - now) * this.pps; }
  draw({ notes, now, state, pressed }) {
    const { x, w, h, laneW, left, t, hitY, dir } = this;
    x.globalAlpha = 1; x.fillStyle = t.bg; x.fillRect(0, 0, w, h);
    const lane = this.cfg.lanes;
    for (let i = 0; i < this.n; i++) {
      const lx = left + i * laneW;
      x.fillStyle = pressed[i] ? (lane[i].color || t.fg) : '#fff';
      x.globalAlpha = pressed[i] ? 0.18 : 0.03;
      x.fillRect(lx, 0, laneW, h);
      x.globalAlpha = 0.12; x.fillStyle = t.fg;
      x.fillRect(lx, 0, 1, h);
    }
    x.globalAlpha = 0.12; x.fillRect(left + this.n * laneW, 0, 1, h);
    x.globalAlpha = 0.6; x.fillRect(left, hitY - 1, this.n * laneW, 2);
    x.globalAlpha = 0.5; x.fillStyle = t.fg; x.font = '14px system-ui'; x.textAlign = 'center';
    for (let i = 0; i < this.n; i++) x.fillText(lane[i].label || String(lane[i].key).toUpperCase(), left + (i + 0.5) * laneW, hitY - dir * 26);

    const pad = 6;
    for (const n of notes) {
      if (n.done && !n.holding) continue;
      const y0 = n.holding ? hitY : this.y(n.time, now), y1 = this.y(n.end, now);
      if (Math.min(y0, y1) > h + 30 || Math.max(y0, y1) < -30) continue;
      const lx = left + n.lane * laneW + pad, nw = laneW - pad * 2;
      x.fillStyle = lane[n.lane].color || t.fg;
      if (n.type === 'hold') {
        x.globalAlpha = n.holding ? 0.6 : 0.3;
        x.fillRect(lx + 4, Math.min(y0, y1), nw - 8, Math.abs(y1 - y0));
      }
      x.globalAlpha = 1;
      x.fillRect(lx, y0 - 7, nw, 14);
    }

    this.hud(now, state);
  }
  hud(now, state) {
    const { x, w, h, t } = this;
    x.globalAlpha = 1; x.fillStyle = t.fg;
    x.font = '600 20px system-ui'; x.textAlign = 'left'; x.fillText(String(state.score), 16, 32);
    if (state.lives > 0 || this.cfg.rules?.lives) { x.textAlign = 'right'; x.fillText('♥ ' + Math.max(0, state.lives), w - 16, 32); }
    if (state.combo > 1) { x.textAlign = 'center'; x.globalAlpha = 0.8; x.fillText(state.combo + ' combo', w / 2, 32); }
    if (state.last) {
      const age = now - state.last.at;
      if (age >= 0 && age < 0.5) {
        x.globalAlpha = 1 - age / 0.5; x.textAlign = 'center'; x.font = '600 28px system-ui';
        x.fillText(state.last.name, w / 2, h * 0.5);
      }
    }
    x.globalAlpha = 1;
  }
}

// One button: rings shrink onto a target circle.
export class SingleRenderer extends LaneRenderer {
  laneAt() { return 0; }
  draw({ notes, now, state, pressed }) {
    const { x, w, h, t } = this, cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.12, l = this.cfg.lanes[0];
    x.globalAlpha = 1; x.fillStyle = t.bg; x.fillRect(0, 0, w, h);
    x.strokeStyle = l.color || t.fg; x.lineWidth = 3;
    x.globalAlpha = pressed[0] ? 1 : 0.6; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
    if (pressed[0]) { x.globalAlpha = 0.2; x.fillStyle = l.color || t.fg; x.fill(); }
    const span = 1.4 / (this.cfg.speed || 1);
    for (const n of notes) {
      const d = n.time - now;
      if (d > span) break;
      if (n.done || d < -0.2) continue;
      x.globalAlpha = 1; x.beginPath(); x.arc(cx, cy, R + Math.max(0, d) * h * 0.4 * (this.cfg.speed || 1), 0, 7); x.stroke();
    }
    x.globalAlpha = 0.5; x.fillStyle = t.fg; x.font = '14px system-ui'; x.textAlign = 'center';
    x.fillText(l.label || String(l.key).toUpperCase(), cx, cy + R + 28);
    this.hud(now, state);
  }
}
export const modes = { lanes: LaneRenderer, single: SingleRenderer };
