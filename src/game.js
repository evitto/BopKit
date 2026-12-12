import { Clock } from './clock.js';
import { parseChart } from './chart.js';
import { Judge } from './judge.js';
import { Input } from './input.js';
import { modes } from './render.js';

const name = new URLSearchParams(location.search).get('game') || 'demo';
const base = `games/${name}/`;
const draft = new URLSearchParams(location.search).has('draft') ? parent.__bopkit : null;
const canvas = document.getElementById('c');
const ui = document.getElementById('ui');
const show = html => { ui.innerHTML = html; };

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}
let def, chartData;
try {
  def = draft ? draft.def : await getJSON(base + 'game.json');
  chartData = draft ? draft.chart : await getJSON(base + def.chart);
} catch (err) {
  show(`<h1>Failed</h1><p>Could not load ${err.message}</p>`);
  throw err;
}
let hooks = {};
try {
  const url = draft ? (draft.hooks.trim() ? URL.createObjectURL(new Blob([draft.hooks], { type: 'text/javascript' })) : null) : new URL(base + 'hooks.js', location.href).href;
  if (url) hooks = (await import(url)).default || {};
} catch (err) { console.warn('hooks failed', err); }

const clock = new Clock();
const renderer = new modes[def.mode || 'lanes'](canvas, def);
let phase = 'ready', chart, judge, lastBeat, endedAt = 0;

const input = new Input(canvas, def.lanes, x => renderer.laneAt(x), clock, {
  press: (l, t) => judge?.press(l, t),
  release: (l, t) => judge?.release(l, t),
});

async function start() {
  phase = 'starting';
  show('');
  input.reset();
  await clock.init();
  chart = parseChart(chartData, def.lanes.length);
  if (draft) { if (draft.audio && !clock.buffer) await clock.loadAudioData(draft.audio.slice(0)); }
  else if (chart.audio && !clock.buffer) await clock.loadAudio(base + chart.audio);
  judge = new Judge(chart.notes, def, hooks);
  lastBeat = -1;
  clock.start(2, chart);
  phase = 'play';
  input.enabled = true;
  requestAnimationFrame(loop);
}

function finish() {
  phase = 'results';
  input.enabled = false;
  endedAt = performance.now();
  const s = judge.s;
  const rows = Object.entries(s.counts).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  show(`<h1>${s.failed ? 'Failed' : 'Clear'}</h1><p>${s.score} points, max combo ${s.maxCombo}</p><table>${rows}</table><p>Tap or press a key to retry</p>`);
  clock.stop();
}

function loop() {
  if (phase !== 'play') return;
  const now = clock.now();
  judge.update(now);
  const b = Math.floor(((now - chart.offset) * chart.bpm) / 60);
  while (lastBeat < b) { lastBeat++; if (lastBeat >= 0) hooks.onBeat?.(lastBeat, judge.s); }
  renderer.draw({ notes: chart.notes, now, state: judge.s, pressed: input.pressed });
  if (judge.s.failed || (judge.finished() && now > chart.lastEnd + 0.5)) return finish();
  requestAnimationFrame(loop);
}

async function togglePause() {
  if (phase === 'play') {
    phase = 'paused'; input.enabled = false; input.reset();
    await clock.pause();
    show('<h1>Paused</h1><p>Esc to resume</p>');
  } else if (phase === 'paused') {
    show(''); await clock.resume(); phase = 'play'; input.enabled = true;
    requestAnimationFrame(loop);
  }
}

function startIfIdle() {
  if (phase === 'ready' || (phase === 'results' && performance.now() - endedAt > 600)) start();
}
addEventListener('keydown', e => (e.key === 'Escape' ? togglePause() : startIfIdle()));
addEventListener('pointerdown', startIfIdle);

show(`<h1>${def.name || name}</h1><p>${def.lanes.map(l => l.label || String(l.key).toUpperCase()).join(' ')}, or tap the lanes</p><p>Tap or press a key to start</p>`);
renderer.draw({ notes: [], now: 0, state: { score: 0, combo: 0, lives: def.rules?.lives || 0 }, pressed: input.pressed });
