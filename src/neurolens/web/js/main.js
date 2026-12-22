// State, wiring and loading. Rendering lives in views.js.

import { Example, NeuronDictionary, fetchJSON, layerOf, phaseOf, stageLabel } from './data.js';
import { NeuronGrid, cellAt, touchedNeuron } from './grid.js';
import { renderAbout } from './about.js';
import { bindBlueprint, renderBlueprint } from './blueprint.js';
import { bindLesson, move, renderLesson, toLesson } from './lesson.js';
import { moveMap, renderMap } from './map.js';
import { bindTerms } from './terms.js';
import { bind3d, render3d } from './view3d.js';
import * as V from './views.js';

const { $, esc } = V;
new MutationObserver(() => $('status').classList.toggle('ready', !!app.status && $('status').textContent === app.status)).observe($('status'), { childList: true });
const progress = label => (got, total) => {
  $('status').textContent = `Loading ${label}: ${(got / 1e6).toFixed(1)} MB${total ? ` of ${(total / 1e6).toFixed(1)} MB` : ''}`;
};

const app = {
  S: { mode: 'text', exId: null, stage: 0, tok: 0, pinned: null, thr: 0.5, colorBy: 'activity', head: -1, view: 'flat', guide: 'intro' },
  ex: null,
  dict: null,
  grid: new NeuronGrid($('mlpc')),
  index: { examples: [], models: {} },
  cache: new Map(),
  dicts: new Map(),
  status: '',
  playing: false,
  tour: false, // running through the layers, playing or paused
  pace: 'Normal',
  play(on, onward = false) { setPlaying(on, onward); },
  nudge(by) { // one part back or ahead by hand: pause, but stay in the run
    const s = Math.max(0, Math.min(lastStage(), S.stage + by));
    if (s === lastStage()) return this.jump(s);
    setPlaying(false, false, true);
    this.setStage(s);
  },
  setPace(p) { this.pace = p; if (this.playing) wait(); renderLesson(this); },
  jump(s) { setPlaying(false); S.guide = null; this.setStage(s); }, // a move by the student stops autoplay
  open(s) { this.jump(s); toLesson(); }, // a part tapped in the model diagram
  guide(g) { setPlaying(false); S.guide = g; this.setStage(g === 'intro' ? 0 : lastStage()); }, // introduction or conclusion
  mode(m) { setMode(m); },
  select(t) { this.S.tok = t; this.redraw(); },
  pin(l, f) { this.S.pinned = { l, f }; this.S.colorBy = 'neuron'; this.redraw(false); },
  setStage(s, animate = true) {
    const S = this.S;
    S.stage = s;
    $('stage').value = s;
    $('stagelbl').textContent = stageLabel(s, this.ex.dims.L);
    moveMap(this);
    showView(this, animate);
    renderLesson(this);
    V.renderInput(this);
    if ($('explore').open) { V.renderLayer(this, animate); V.renderLens(this); V.renderAttention(this); V.renderNeuron(this); }
    for (const k of ['activity', 'attention', 'neuron']) $(`cb-${k}`).setAttribute('aria-pressed', S.colorBy === k);
    window.claude?.hot?.snapshot?.(() => ({ ...S }));
  },
  redraw(animate = true) { if (this.ex) { renderMap(this); this.setStage(this.S.stage, animate); } },
};
const { S } = app;

// Three pictures of the same model: the overview, the 3D view and one layer up close.
const VIEWS = { flat: 'mapsvg', solid: 'solid', blue: 'blue' };
function showView(a, animate) {
  for (const [v, id] of Object.entries(VIEWS)) {
    $(id).toggleAttribute('hidden', a.S.view !== v);
    $(`v-${v}`).setAttribute('aria-pressed', a.S.view === v);
  }
  if (a.S.view === 'solid') render3d(a, animate);
  else if (a.S.view === 'blue') renderBlueprint(a);
  else $('viewnote').textContent = `Your input enters ${$('mapbox').clientWidth < 600 ? 'at the top' : 'on the left'}. Each block reads from the line and adds its result back (+). Tap any part to open it. *The model answers only at the Output; the words under each layer are our peek at unfinished numbers.`;
}
for (const v of Object.keys(VIEWS)) $(`v-${v}`).onclick = () => { S.view = v; app.redraw(false); };
bind3d(app);
bindBlueprint(app);
bindTerms();
bindLesson(app);
if (matchMedia('(max-width:700px)').matches) $('explore').open = false; // long, optional and best opened on purpose

// ------------------------------------------------------------------ controls
const lastStage = () => 2 * app.ex.dims.L + 1;
// Seconds per part: enough to watch the picture and read its two short sentences.
const PACES = { Slow: 9, Normal: 6, Fast: 3 };
let timer = 0;
function wait() { clearTimeout(timer); timer = setTimeout(advance, PACES[app.pace] * 1000); }
function advance() {
  if (document.hidden) return wait(); // nobody is watching
  if (S.stage + 1 >= lastStage()) return app.jump(lastStage()); // the answer is a normal lesson chapter
  app.setStage(S.stage + 1);
  wait();
}
// `onward` starts with the next part at once; `stay` keeps a paused run open.
function setPlaying(on, onward = false, stay = false) {
  clearTimeout(timer);
  app.playing = on;
  app.tour = on || stay;
  $('play').textContent = on ? 'Pause' : 'Play';
  if (!on) return;
  S.guide = null;
  if (onward) return advance();
  app.setStage(S.stage >= lastStage() ? 0 : S.stage);
  wait();
}
const toggle = () => { if (app.playing) app.nudge(0); else setPlaying(true, app.tour); };
app.toggle = toggle;
$('play').onclick = toggle;
$('prev').onclick = () => (app.tour ? app.nudge(-1) : app.jump(Math.max(0, S.stage - 1)));
$('next').onclick = () => (app.tour ? app.nudge(1) : app.jump(Math.min(lastStage(), S.stage + 1)));
$('stage').oninput = e => app.jump(+e.target.value);
$('thr').oninput = e => { S.thr = +e.target.value; $('thrv').textContent = S.thr.toFixed(2); app.redraw(false); };
$('unpin').onclick = () => { S.pinned = null; if (S.colorBy === 'neuron') S.colorBy = 'activity'; app.redraw(false); };
for (const k of ['activity', 'attention', 'neuron']) {
  $(`cb-${k}`).onclick = () => {
    if (k === 'neuron' && !S.pinned) { $('explore').open = true; if (app.ex && phaseOf(S.stage, app.ex.dims.L) !== 'mlp') app.jump(2 * layerOf(S.stage, app.ex.dims.L) + 2); return requestAnimationFrame(() => $('p-mlp').scrollIntoView({ block: 'center' })); }
    S.colorBy = k; app.redraw(false);
  };
}
addEventListener('keydown', e => {
  const a = document.activeElement;
  if (!app.ex || e.altKey || e.ctrlKey || e.metaKey || a?.matches('input, textarea')) return;
  if (e.key === 'ArrowRight') move(app, 1);
  if (e.key === 'ArrowLeft') move(app, -1);
});

$('mlpc').onclick = e => { const i = e.pointerType === 'mouse' ? cellAt(e.currentTarget, e) : touchedNeuron(e.currentTarget, e, app.ex.mlpRow(layerOf(S.stage, app.ex.dims.L), S.tok)); if (i >= 0) app.pin(layerOf(S.stage, app.ex.dims.L), i); };
$('mlpc').onpointermove = e => { const i = cellAt(e.currentTarget, e); i < 0 ? V.hideTip() : V.showTip(e, V.neuronTip(app, i)); };
$('resc').onpointermove = e => {
  const c = e.currentTarget, i = cellAt(c, e);
  i < 0 ? V.hideTip() : V.showTip(e, `Residual dim ${i}<br>value <b>${c._vals[i].toFixed(3)}</b>`);
};
for (const id of ['mlpc', 'resc']) $(id).onpointerleave = V.hideTip;
for (const d of document.querySelectorAll('details[data-redraw]')) d.ontoggle = () => app.redraw(false);
new ResizeObserver(() => app.redraw(false)).observe($('mapbox'));

// ------------------------------------------------------------------ loading
async function dictionary(model) {
  const url = app.index.models[model]?.neurons;
  if (!url || app.dicts.has(model)) return;
  app.dicts.set(model, null);
  try {
    app.dicts.set(model, new NeuronDictionary(await fetchJSON(url, progress('neuron dictionary'))));
  } catch { app.dicts.delete(model); }
  $('status').textContent = app.status;
  if (app.ex?.model === model) { app.dict = app.dicts.get(model); app.redraw(false); }
}

function show(ex) {
  setPlaying(false);
  if (app.ex?.kind !== ex.kind) $('inputview').innerHTML = '';
  app.ex = ex;
  app.dict = app.dicts.get(ex.model) ?? null;
  const { L, F, H, T } = ex.dims;
  S.tok = Math.min(S.tok, T - 1);
  if (S.pinned && (S.pinned.l >= L || S.pinned.f >= F)) S.pinned = null;
  if (!S.pinned && S.colorBy === 'neuron') S.colorBy = 'activity';
  if (S.head >= H) S.head = -1;
  S.stage = Math.min(S.stage, 2 * L + 1);
  $('stage').max = 2 * L + 1;
  $('inputtitle').textContent = ex.kind === 'text' ? 'Your input · tap a token to follow it' : 'Your input · tap a patch to follow it';
  $('status').textContent = app.status = `${ex.title} · ${L} layers · ${F.toLocaleString()} MLP neurons and ${H} attention heads per layer · ${T} tokens`;
  app.redraw(false);
  renderAbout(app);
  dictionary(ex.model);
}

// The page keeps showing the old example, untouched, until the new one has arrived. The last choice wins.
async function open(id, fresh = true) {
  const e = app.index.examples.find(x => x.id === id);
  if (!e) return;
  app.wanted = id;
  renderExamples();
  let ex = app.cache.get(id);
  if (!ex) {
    try { ex = new Example(await fetchJSON(e.file, progress(e.label))); }
    catch (err) { if (app.wanted === id) $('status').textContent = `Could not load ${e.label}: ${err.message}`; return; }
    app.cache.set(id, ex);
  }
  if (app.wanted !== id) return;
  if (fresh) reset();
  S.exId = id;
  show(ex);
}

function renderExamples() {
  const list = app.index.examples.filter(e => e.kind === S.mode);
  $('examples').innerHTML = list.map(e => `<button data-id="${esc(e.id)}" aria-pressed="${e.id === app.wanted}">${esc(e.label)}</button>`).join('');
  $('examples').querySelectorAll('button').forEach(b => { b.onclick = () => open(b.dataset.id); });
  return list;
}

function reset() { Object.assign(S, { tok: S.mode === 'text' ? 1e9 : 0, pinned: null, head: -1, stage: 0, guide: 'intro', colorBy: 'activity' }); }

function setMode(mode, keep = false) {
  S.mode = mode;
  for (const m of ['text', 'vision']) $(`m-${m}`).setAttribute('aria-pressed', m === mode);
  for (const el of document.querySelectorAll('[data-mode]')) el.hidden = el.dataset.mode !== mode;
  const list = renderExamples(), target = keep && list.some(e => e.id === S.exId) ? S.exId : list[0]?.id;
  if (target) open(target, !keep);
  else $('status').textContent = 'No bundled examples for this model. Run it on your own input above.';
}
$('m-text').onclick = () => setMode('text');
$('m-vision').onclick = () => setMode('vision');

// Live mode, when served by `neurolens serve`.
async function runLive(path, body, type, label) {
  $('status').textContent = 'Running the model…';
  try {
    const ex = new Example(await fetchJSON(path, () => {}, { method: 'POST', body, headers: { 'Content-Type': type } }));
    const id = `live-${Date.now()}`;
    app.index.examples.push({ id, kind: ex.kind, label });
    app.cache.set(id, ex);
    app.wanted = id; renderExamples(); reset(); S.exId = id; show(ex);
  } catch (err) { $('status').textContent = `Live run failed: ${err.message}`; }
}
$('live').onsubmit = e => {
  e.preventDefault();
  const t = $('live-text').value.trim();
  if (t) runLive('api/run/text', JSON.stringify({ text: t }), 'application/json', t.length > 28 ? `${t.slice(0, 26)}…` : t);
};
$('live-pick').onclick = () => $('live-img').click();
$('live-img').onchange = e => {
  const f = e.target.files[0];
  if (f) runLive('api/run/image', f, f.type || 'image/jpeg', f.name.slice(0, 24));
  e.target.value = '';
};

async function start(saved) {
  try { app.index = await fetchJSON('data/index.json', progress('index')); }
  catch (err) { $('status').textContent = `Could not load data: ${err.message}`; }
  try {
    if ((await fetch('api/config')).ok) $('live').hidden = false;
  } catch { /* static hosting: no live server */ }
  if (saved?.mode) {
    Object.assign(S, saved);
    $('thr').value = S.thr; $('thrv').textContent = S.thr.toFixed(2);
    setMode(S.mode, true);
  } else setMode(app.index.examples.some(e => e.kind === 'text') || !$('live').hidden ? 'text' : 'vision');
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
