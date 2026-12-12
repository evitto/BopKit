// Chart: { bpm, offset, audio?, notes: [[beat, lane, holdBeats?] | {t, lane, d?, type?}] }
export function parseChart(c, laneCount) {
  const spb = 60 / c.bpm, offset = c.offset || 0;
  const notes = c.notes
    .map(n => {
      const o = Array.isArray(n) ? { t: n[0], lane: n[1], d: n[2] } : n;
      const d = o.d || 0, time = offset + o.t * spb;
      return { time, end: time + d * spb, lane: o.lane, type: o.type || (d > 0 ? 'hold' : 'tap'), done: false, holding: false };
    })
    .filter(n => n.lane >= 0 && n.lane < laneCount)
    .sort((a, b) => a.time - b.time);
  const lastEnd = Math.max(0, ...notes.map(n => n.end));
  return { notes, bpm: c.bpm, offset, audio: c.audio, lastEnd, beats: Math.ceil((lastEnd - offset) / spb) + 4 };
}
