import { zip } from './zip.js';
const $ = s => document.querySelector(s);
const hex6 = c => (/^#[0-9a-f]{3}$/i.test(c) ? '#' + [...c.slice(1)].map(x => x + x).join('') : c);
const blank = () => ({
  def: {
    name: 'My Game', mode: 'lanes', scroll: 'down', speed: 1, chart: 'chart.json',
    lanes: [['D', '#ee6666'], ['F', '#66ee66'], ['J', '#6666ee'], ['K', '#eeee66']].map(([key, color]) => ({ key, color })),
    judgments: [{ name: 'perfect', ms: 35, score: 300 }, { name: 'good', ms: 90, score: 100 }, { name: 'miss', ms: 150, score: 0 }],
    rules: { lives: 10, comboBonus: true }, theme: { bg: '#111111', fg: '#eeeeee' },
  },
  chart: { bpm: 120, offset: 0, notes: [] },
  hooks: '',
});
const PK = 'bopkit.projects';
const store = () => { try { return JSON.parse(localStorage.getItem(PK)) || {}; } catch { return {}; } };
let cur = localStorage.getItem('bopkit.current'), G = (cur && store()[cur]?.G) || null, H = [], hi = -1;
G = G || blank();
function persist() {
  if (!cur) return;
  const p = store(); p[cur] = { G, updated: Date.now() };
  try { localStorage.setItem(PK, JSON.stringify(p)); localStorage.setItem('bopkit.current', cur); } catch {}
}
function commit() {
  const j = JSON.stringify(G);
  if (H[hi] === j) return;
  H = H.slice(0, hi + 1); H.push(j); if (H.length > 60) H.shift(); hi = H.length - 1;
}
const jump = d => { const k = hi + d; if (k < 0 || k >= H.length) return; hi = k; G = JSON.parse(H[hi]); persist(); render(); };
let audio = null, tab = 'chart', snap = 2, topBeat = -1, playing = false, tp = 0, t0 = 0, lastTick = -1, drag = null, cv, au, actx;
const save = () => { commit(); persist(); };
const setP = (o, path, v) => { const k = path.split('.'); const last = k.pop(); k.forEach(x => (o = o[x])); o[last] = v; };

// ---------- tabs ----------
const gameTab = () => {
  const d = G.def, r = d.rules, t = d.theme;
  return `<div class="form">
    <label>Mode<input value="${d.mode}" disabled></label>
    <label>Scroll<select data-p="scroll"><option>down</option><option>up</option></select></label>
    <label>Speed<input type="number" step="0.1" data-p="speed" value="${d.speed}"></label>
    <label>Lives (0 = endless)<input type="number" data-p="rules.lives" value="${r.lives}"></label>
    <label>Combo bonus<input type="checkbox" data-p="rules.comboBonus" ${r.comboBonus ? 'checked' : ''}></label>
    <label>Background<input type="color" data-p="theme.bg" value="${hex6(t.bg)}"></label>
    <label>Text<input type="color" data-p="theme.fg" value="${hex6(t.fg)}"></label>
  </div>
  <table><tr><th>Lane key</th><th>Color</th><th></th></tr>${d.lanes.map((l, i) =>
    `<tr><td><input size="9" data-l="${i}.key" value="${l.key}"></td><td><input type="color" data-l="${i}.color" value="${hex6(l.color)}"></td><td><button data-a="delL" data-i="${i}">Remove</button></td></tr>`).join('')}
  </table><button data-a="addL">Add lane</button>
  <p class="dim">Judgments: the last one is the miss window.</p>
  <table><tr><th>Name</th><th>Window ms</th><th>Score</th><th></th></tr>${d.judgments.map((j, i) =>
    `<tr><td><input size="8" data-j="${i}.name" value="${j.name}"></td><td><input type="number" data-j="${i}.ms" value="${j.ms}"></td><td><input type="number" data-j="${i}.score" value="${j.score}"></td><td><button data-a="delJ" data-i="${i}">Remove</button></td></tr>`).join('')}
  </table><button data-a="addJ">Add judgment</button>`;
};
const chartTab = () => `<div class="chart"><div class="bar">
  <button id="play">Play</button>
  <label>BPM <input type="number" data-c="bpm" value="${G.chart.bpm}"></label>
  <label>Offset s <input type="number" step="0.01" data-c="offset" value="${G.chart.offset}"></label>
  <label>Snap <select id="snap">${[1, 2, 3, 4, 6, 8].map(n => `<option value="${n}" ${n === snap ? 'selected' : ''}>1/${n}</option>`).join('')}</select></label>
  <button id="aud">${audio ? audio.name : 'Load audio'}</button>
  <span class="dim">Click to add or remove, drag for a hold, wheel to scroll, space to play. ${G.chart.notes.length} notes</span>
  </div><canvas id="cv"></canvas></div>`;
const codeTab = () => `<p class="dim">Optional hooks.js: onHit(note, judgment, state), onMiss(note, state), onBeat(beat, state)</p>
  <textarea id="code" spellcheck="false" placeholder="export default {\n  onHit(note, judgment, state) {},\n};">${G.hooks.replace(/</g, '&lt;')}</textarea>`;

const assetsHtml = () => `<p class="dim">Beatmaps</p><button data-v="chart">chart.json (${G.chart.notes.length})</button>
  <p class="dim">Audio</p><button id="aud2">${audio ? audio.name : 'Import audio'}</button>
  <p class="dim">Scripts</p><button data-v="code">hooks.js</button>`;
function render() {
  stop();
  $('#main').innerHTML = tab === 'code' ? codeTab() : chartTab();
  $('#insp').innerHTML = '<p class="dim">Properties</p>' + gameTab();
  $('#assets').innerHTML = assetsHtml();
  $('#pname').value = G.def.name;
  $('[data-p=scroll]').value = G.def.scroll;
  $('#aud2').onclick = () => $('#file').click();
  if (tab === 'chart') initChart();
}

document.addEventListener('input', e => {
  const t = e.target, v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? Number(t.value) : t.value;
  if (t.dataset.p) setP(G.def, t.dataset.p, v);
  else if (t.dataset.l) { const [i, k] = t.dataset.l.split('.'); G.def.lanes[i][k] = v; }
  else if (t.dataset.j) { const [i, k] = t.dataset.j.split('.'); G.def.judgments[i][k] = v; }
  else if (t.dataset.c) G.chart[t.dataset.c] = v;
  else if (t.id === 'code') G.hooks = t.value;
  else if (t.id === 'snap') snap = Number(t.value);
  save();
});
document.addEventListener('click', e => {
  if (e.target.dataset.v) { tab = e.target.dataset.v; render(); return; }
  const a = e.target.dataset.a, i = Number(e.target.dataset.i), d = G.def;
  if (!a) return;
  if (a === 'addL') d.lanes.push({ key: '?', color: '#ffffff' });
  if (a === 'delL' && d.lanes.length > 1) { d.lanes.splice(i, 1); G.chart.notes = G.chart.notes.filter(n => n[1] < d.lanes.length); }
  if (a === 'addJ') d.judgments.splice(d.judgments.length - 1, 0, { name: 'ok', ms: 120, score: 50 });
  if (a === 'delJ' && d.judgments.length > 2) d.judgments.splice(i, 1);
  save(); render();
});

// ---------- chart editor ----------
const PPB = 64;
const laneBox = () => { const n = G.def.lanes.length, W = cv.clientWidth, lw = Math.min(90, W / n); return { n, lw, left: (W - lw * n) / 2 }; };
function pos(e) {
  const r = cv.getBoundingClientRect(), { n, lw, left } = laneBox();
  const lane = Math.floor((e.clientX - r.left - left) / lw);
  return { lane: lane >= 0 && lane < n ? lane : -1, beat: Math.max(0, Math.round((topBeat + (e.clientY - r.top) / PPB) * snap) / snap) };
}
function initChart() {
  cv = $('#cv');
  au = au || new Audio();
  if (audio) au.src = audio.url;
  cv.onpointerdown = e => { const p = pos(e); if (p.lane < 0) return; drag = { lane: p.lane, t: p.beat, cur: p.beat }; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (drag) drag.cur = pos(e).beat; };
  cv.onpointerup = e => {
    if (!drag) return;
    const d = pos(e).beat - drag.t, N = G.chart.notes, i = N.findIndex(n => n[1] === drag.lane && Math.abs(n[0] - drag.t) < 1e-6);
    if (i >= 0) N.splice(i, 1);
    if (d > 0 || i < 0) N.push(d > 0 ? [drag.t, drag.lane, d] : [drag.t, drag.lane]);
    N.sort((a, b) => a[0] - b[0]);
    drag = null; save();
  };
  cv.addEventListener('wheel', e => { if (!playing) { topBeat = Math.max(-1, topBeat + e.deltaY / PPB); e.preventDefault(); } }, { passive: false });
  $('#play').onclick = toggle;
  $('#aud').onclick = () => { $('#file').click(); };
  requestAnimationFrame(draw);
}
const spb = () => 60 / G.chart.bpm;
function toggle() {
  if (playing) return stop();
  const start = Math.max(0, topBeat + 1);
  tp = (G.chart.offset || 0) + start * spb();
  playing = true; lastTick = Math.floor(start) - 1;
  if (audio) { au.currentTime = tp; au.play(); } else t0 = performance.now() - tp * 1000;
  $('#play') && ($('#play').textContent = 'Stop');
}
function stop() { if (playing && au) au.pause(); playing = false; $('#play') && ($('#play').textContent = 'Play'); }
function tick() {
  actx = actx || new AudioContext();
  const o = actx.createOscillator(), g = actx.createGain();
  o.frequency.value = 900; g.gain.setValueAtTime(0.1, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.04);
  o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.05);
}
function draw() {
  if (tab !== 'chart' || !cv || !cv.isConnected) return;
  const d = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
  const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
  let playBeat = null;
  if (playing) {
    tp = audio ? au.currentTime : (performance.now() - t0) / 1000;
    playBeat = (tp - (G.chart.offset || 0)) / spb();
    topBeat = playBeat - 1;
    if (!audio && Math.floor(playBeat) > lastTick) { lastTick = Math.floor(playBeat); tick(); }
  }
  const { n, lw, left } = laneBox(), L = G.def.lanes, yOf = b => (b - topBeat) * PPB;
  x.fillStyle = '#111'; x.fillRect(0, 0, W, H);
  for (let b = Math.max(0, Math.floor(topBeat)); yOf(b) < H; b++) {
    for (let s = 0; s < snap; s++) {
      const y = yOf(b + s / snap); x.globalAlpha = s ? 0.07 : b % 4 ? 0.25 : 0.5; x.fillStyle = '#fff'; x.fillRect(left, y, lw * n, 1);
    }
    if (b % 4 === 0) { x.globalAlpha = 0.5; x.font = '11px system-ui'; x.fillText(String(b), 6, yOf(b) - 3); }
  }
  x.globalAlpha = 0.25; for (let i = 0; i <= n; i++) x.fillRect(left + i * lw, 0, 1, H);
  const note = (t, lane, dur, a) => {
    const y0 = yOf(t), y1 = yOf(t + dur), nx = left + lane * lw + 5;
    x.fillStyle = L[lane].color; x.globalAlpha = a * 0.35;
    if (dur) x.fillRect(nx + 4, y0, lw - 18, y1 - y0);
    x.globalAlpha = a; x.fillRect(nx, y0 - 6, lw - 10, 12);
  };
  for (const [t, lane, dur = 0] of G.chart.notes) if (lane < n && yOf(t + dur) > -20 && yOf(t) < H + 20) note(t, lane, dur, 1);
  if (drag) note(drag.t, drag.lane, Math.max(0, drag.cur - drag.t), 0.5);
  if (playBeat !== null) { x.globalAlpha = 0.9; x.fillStyle = '#fff'; x.fillRect(left, yOf(playBeat), lw * n, 2); }
  x.globalAlpha = 1;
  requestAnimationFrame(draw);
}
addEventListener('keydown', e => { if (e.code === 'Space' && tab === 'chart' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !$('#tf') && !$('#start')) { e.preventDefault(); toggle(); } });

// ---------- files ----------
$('#file').onchange = async e => {
  for (const f of e.target.files) {
    if (f.type.startsWith('audio/')) {
      if (audio) URL.revokeObjectURL(audio.url);
      audio = { name: f.name, buf: await f.arrayBuffer(), url: URL.createObjectURL(f), type: f.type };
      continue;
    }
    const text = await f.text();
    if (f.name === 'game.json') G.def = JSON.parse(text);
    else if (f.name === 'chart.json') G.chart = JSON.parse(text);
    else if (f.name === 'hooks.js') G.hooks = text;
  }
  e.target.value = ''; save(); render();
};
$('#imp').onclick = () => { alert('Select game.json, chart.json, hooks.js and the audio file together.'); $('#file').click(); };
$('#exp').onclick = () => {
  const slug = (G.def.name || 'game').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game', enc = new TextEncoder(), dir = `games/${slug}/`;
  const ext = audio ? (audio.name.split('.').pop() || 'mp3') : '', chart = { ...G.chart };
  if (audio) chart.audio = 'song.' + ext; else delete chart.audio;
  const files = [
    { name: dir + 'game.json', data: enc.encode(JSON.stringify({ ...G.def, chart: 'chart.json' }, null, 2)) },
    { name: dir + 'chart.json', data: enc.encode(JSON.stringify(chart)) },
  ];
  if (G.hooks.trim()) files.push({ name: dir + 'hooks.js', data: enc.encode(G.hooks) });
  if (audio) files.push({ name: dir + 'song.' + ext, data: new Uint8Array(audio.buf) });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zip(files)); a.download = slug + '.zip'; a.click();
};
function playDraft(g, buf) {
  if ($('#tf')) return;
  stop();
  window.__bopkit = { def: g.def, chart: { ...g.chart, audio: undefined }, hooks: g.hooks, audio: buf };
  const f = document.createElement('iframe'), b = document.createElement('button');
  f.id = 'tf'; f.src = 'index.html?draft=1'; b.id = 'x'; b.textContent = 'Close';
  b.onclick = () => { f.remove(); b.remove(); };
  document.body.append(f, b);
}
$('#test').onclick = () => playDraft(G, audio?.buf);
$('#save').onclick = e => { persist(); e.target.textContent = 'Saved'; setTimeout(() => (e.target.textContent = 'Save'), 800); };
$('#undo').onclick = () => jump(-1);
$('#redo').onclick = () => jump(1);
$('#pname').oninput = e => { G.def.name = e.target.value; save(); };
$('#proj').onclick = () => showStart();

// ---------- templates & projects ----------
const gen = (n, bpm, seed, dens = 0.5, holds = true) => {
  let s = seed; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, N = [];
  for (let b = 4; b < 36; b += 0.5) if (r() < dens) { const l = Math.floor(r() * n); if (holds && r() < 0.12) { N.push([b, l, 1.5]); b += 1.5; } else N.push([b, l]); }
  return { bpm, offset: 0, notes: N };
};
const lanesOf = (keys, cols) => keys.map((key, i) => ({ key, color: cols[i % cols.length] }));
const RGB = ['#ee6666', '#66ee66', '#6666ee', '#eeee66'];
const tdef = o => ({ ...structuredClone(blank().def), ...o });
const TPL = [
  { id: 'blank', name: 'Empty project', desc: 'Four lanes, no notes. Build it your way.', mech: 'Lanes', diff: 'Any', def: tdef({}), chart: blank().chart },
  { id: 'lanes', name: 'Lane-based', desc: 'Notes fall down four lanes.', mech: 'Tap, hold', diff: 'Easy', def: tdef({}), chart: gen(4, 120, 7) },
  { id: 'piano', name: 'Piano / key-based', desc: 'Seven keys, busier charts.', mech: 'Tap, hold, 7 keys', diff: 'Medium', def: tdef({ lanes: lanesOf([...'ASDFJKL'], ['#eeeeee', '#66aaee']) }), chart: gen(7, 130, 3, 0.6) },
  { id: 'dance', name: 'Dance-based', desc: 'Step on the arrow keys.', mech: 'Tap, hold, arrows', diff: 'Easy', def: tdef({ lanes: ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'].map((key, i) => ({ key, label: '←↓↑→'[i], color: RGB[i] })) }), chart: gen(4, 110, 11, 0.45) },
  { id: 'single', name: 'Single-button', desc: 'One button. Press as rings close in.', mech: 'Tap, one input', diff: 'Easy', def: tdef({ mode: 'single', lanes: [{ key: ' ', label: 'Space', color: '#66ccee' }] }), chart: gen(1, 100, 5, 0.4, false) },
];
const SOON = ['Drum-based', 'Circular / radial', 'Highway', 'Scanning line', 'Cursor-based', 'Flick / gesture', 'Spatial / 3D', 'Rhythm minigame'];
const open = id => { cur = id; G = store()[id].G; audio = null; H = []; hi = -1; commit(); localStorage.setItem('bopkit.current', cur); render(); };
function showStart() {
  $('#start')?.remove();
  const el = document.createElement('div'), ps = Object.entries(store()).sort((a, b) => b[1].updated - a[1].updated);
  el.id = 'start';
  el.innerHTML = `<h2>New project</h2><div class="cards">${TPL.map(t => `<div class="card"><b>${t.name}</b><span>${t.desc}</span><span class="dim">${t.mech}. ${t.diff}.</span><div class="bar"><button data-n="${t.id}">Create project</button><button data-pv="${t.id}">Preview</button></div></div>`).join('')}${SOON.map(n => `<div class="card soon"><b>${n}</b><span>Coming soon</span></div>`).join('')}</div>
    ${ps.length ? `<h2>Projects</h2><table>${ps.map(([id, p]) => `<tr><td>${p.G.def.name}</td><td><button data-o="${id}">Open</button></td><td><button data-d="${id}">Delete</button></td></tr>`).join('')}</table>` : ''}
    ${cur ? '<p><button data-x="1">Close</button></p>' : ''}`;
  el.onclick = e => {
    const d = e.target.dataset, t = TPL.find(t => t.id === (d.n || d.pv));
    if (d.pv) playDraft({ def: t.def, chart: t.chart, hooks: '' }, null);
    else if (d.n) {
      cur = 'p' + Date.now(); G = { def: structuredClone(t.def), chart: structuredClone(t.chart), hooks: '' };
      G.def.name = t.id === 'blank' ? 'Untitled' : t.name; audio = null; H = []; hi = -1; save(); el.remove(); render();
    } else if (d.o) { open(d.o); el.remove(); }
    else if (d.d && confirm('Delete this project?')) {
      const p = store(); delete p[d.d]; localStorage.setItem(PK, JSON.stringify(p));
      if (cur === d.d) { cur = null; localStorage.removeItem('bopkit.current'); }
      showStart();
    } else if (d.x) el.remove();
  };
  document.body.append(el);
}
commit();
render();
if (!cur) showStart();
