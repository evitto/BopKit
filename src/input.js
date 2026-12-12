// Keyboard + pointer -> lane press/release, timestamped to the audio clock.
export class Input {
  constructor(canvas, lanes, laneAt, clock, cb) {
    this.enabled = false;
    this.pressed = lanes.map(() => false);
    const keys = new Map(lanes.map((l, i) => [String(l.key).toLowerCase(), i]));
    const ptrs = new Map();
    const down = (i, ms) => { if (this.pressed[i]) return; this.pressed[i] = true; cb.press(i, clock.fromPerf(ms)); };
    const up = (i, ms) => { if (!this.pressed[i]) return; this.pressed[i] = false; cb.release(i, clock.fromPerf(ms)); };

    addEventListener('keydown', e => {
      const i = keys.get(e.key.toLowerCase());
      if (!this.enabled || e.repeat || i === undefined) return;
      e.preventDefault();
      down(i, e.timeStamp);
    });
    addEventListener('keyup', e => {
      const i = keys.get(e.key.toLowerCase());
      if (i !== undefined) up(i, e.timeStamp);
    });
    canvas.addEventListener('pointerdown', e => {
      const i = laneAt(e.clientX);
      if (!this.enabled || i < 0) return;
      canvas.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, i);
      down(i, e.timeStamp);
    });
    const end = e => {
      const i = ptrs.get(e.pointerId);
      if (i === undefined) return;
      ptrs.delete(e.pointerId);
      up(i, e.timeStamp);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
  reset() { this.pressed.fill(false); }
}
