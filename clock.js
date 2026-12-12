// Single source of truth for time: the audio clock. Song time is in seconds, starts negative during lead-in.
export class Clock {
  constructor() {
    this.ctx = null;
    this.startAt = 0;
    this.buffer = null;
    this.calib = Number(localStorage.getItem('bopkit.calib') || 0) / 1000; // input offset, seconds
  }
  async init() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    await this.ctx.resume();
  }
  async loadAudio(url) {
    const buf = await (await fetch(url)).arrayBuffer();
    this.buffer = await this.ctx.decodeAudioData(buf);
  }
  async loadAudioData(ab) { this.buffer = await this.ctx.decodeAudioData(ab); }
  start(leadIn, { bpm, offset, beats }) {
    const c = this.ctx;
    this.startAt = c.currentTime + leadIn;
    if (this.buffer) {
      this.src = c.createBufferSource();
      this.src.buffer = this.buffer;
      this.src.connect(c.destination);
      this.src.start(this.startAt);
    } else {
      this.click(bpm, offset, beats);
    }
  }
  // Fallback track: metronome, so a game works without any audio file.
  click(bpm, offset, beats) {
    const c = this.ctx;
    for (let i = 0; i < beats; i++) {
      const t = this.startAt + offset + (i * 60) / bpm;
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = i % 4 ? 800 : 1200;
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.06);
    }
  }
  now() {
    return this.ctx.currentTime - (this.ctx.outputLatency || 0) - this.startAt;
  }
  // Convert an input event timestamp (performance.now ms) to song time.
  fromPerf(ms) {
    const ts = this.ctx.getOutputTimestamp();
    if (!ts.performanceTime) return this.now() - this.calib;
    return ts.contextTime + (ms - ts.performanceTime) / 1000 - this.startAt - this.calib;
  }
  pause() { return this.ctx.suspend(); }
  resume() { return this.ctx.resume(); }
  async stop() {
    if (this.ctx) { await this.ctx.close(); this.ctx = null; }
  }
}
