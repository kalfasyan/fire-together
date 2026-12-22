// The guided lesson under the model diagram: picks the scene for the current part, plays it, and
// keeps captions, idea boxes and expandable sections in step with it.

import { layerOf, phaseOf } from './data.js';
import { CHAPTERS, CHECKS, IDEAS, MISTAKES, MORE, NEXT, ONCE, RECAP, STEPS, TOUR } from './lessons.js';
import { Pen } from './pen.js';
import { chapterStory, storyOfExample } from './story.js';
import { SCENES } from './scenes.js';
import { $, esc, image, short, shown } from './views.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const PAYOFF = { embed: 0, attn: 3, mlp: 2, output: 0, intro: 0, wrap: 0 }; // where to open a part the student has already met
const DURATION = 2600;
const L = { key: '', step: 0, t: 1, raf: 0, met: new Set(), html: '', answered: {}, guesses: {}, asked: {}, c: null, knob: undefined };
const phaseNow = ({ S, ex }) => S.guide ?? phaseOf(S.stage, ex.dims.L); // the introduction and conclusion have no place on the depth slider

// Offscreen pictures of pixels: patch colours and filters, cached per example.
const cache = new WeakMap();
function pixels(ex, img, patch) {
  const store = cache.get(ex) ?? cache.set(ex, new Map()).get(ex);
  if (!store.has(patch)) {
    const c = document.createElement('canvas'), P = ex.patch, g = ex.grid, n = patch - 1;
    c.width = c.height = P;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, (n % g) * P, Math.floor(n / g) * P, P, P, 0, 0, P, P);
    store.set(patch, x.getImageData(0, 0, P, P).data);
  }
  return store.get(patch);
}
function filterPicture(ex, i) {
  const store = cache.get(ex) ?? cache.set(ex, new Map()).get(ex), key = `f${i}`;
  if (!store.has(key)) {
    const c = document.createElement('canvas'), P = ex.patch, d = new ImageData(P, P);
    for (let k = 0; k < P * P; k++) d.data.set([...ex.filterBytes.subarray((i * P * P + k) * 3, (i * P * P + k) * 3 + 3), 255], k * 4);
    c.width = c.height = P;
    c.getContext('2d').putImageData(d, 0, 0);
    store.set(key, c);
  }
  return store.get(key);
}

// Everything a scene or caption needs, taken from the example being shown.
function context(app, phase, l) {
  const { ex, S, dict } = app, text = ex.kind === 'text', { D, F, L: layers } = ex.dims;
  const name = s => (text ? shown(s).trim() || '␣' : short(s));
  const c = { ex, text, l, thr: S.thr, g: ex.grid, P: ex.patch, esc, narrow: $('scene').clientWidth < 520, tokens: text ? ex.tokens.map(name) : ex.tokens };
  if (S.guide) { c.tok = text ? ex.dims.T - 1 : 0; Object.assign(c, storyOfExample(app), { guessed: L.guesses[S.exId] }); }
  else c.tok = phase === 'output' && !text ? 0 : S.tok;
  if (!text) {
    c.img = image(app);
    if (!c.img) return null; // drawn again when the image has loaded
    c.patch = S.tok || Math.floor(ex.grid * 0.5) * ex.grid + Math.floor(ex.grid * 0.5) + 1; // [CLS] has no pixels
    c.row = Math.floor((c.patch - 1) / c.g); c.col = (c.patch - 1) % c.g;
  }
  c.who = text ? `“${c.tokens[c.tok]}”` : c.tok ? 'The patch' : '[CLS]';
  if (phase === 'embed') {
    const at = text ? c.tok : c.patch;
    c.content = ex.content.slice(0, at * D, D);
    c.input = ex.residRow('res', 0, at);
    c.position = c.input.map((v, i) => v - c.content[i]);
    if (!text) {
      c.pixels = pixels(ex, c.img, c.patch);
      c.bestFilters = [...c.content.keys()].sort((a, b) => Math.abs(c.content[b]) - Math.abs(c.content[a])).slice(0, 5).map(i => ({ i, score: c.content[i], picture: filterPicture(ex, i) }));
    }
  } else if (phase === 'attn') {
    let h = ex.hasHeads(c.tok) ? S.head : -1;
    if (text) { // one head from question to answer; if none is chosen, the one that listens hardest to another token
      const others = i => { const w = ex.attnRow(l, i, c.tok); let b = 0; for (let k = 1; k < w.length; k++) if (k !== c.tok) b = Math.max(b, w[k]); return b; };
      h = c.oneHead = h >= 0 ? h : [...Array(ex.dims.H).keys()].reduce((a, b) => (others(b) > others(a) ? b : a));
      c.roles = Object.fromEntries(['q', 'k', 'v'].map(r => [r, ex.headVector(r, l, c.oneHead, c.tok)]));
      const w = ex.attnRow(l, c.oneHead, c.tok);
      c.matches = [...Array(c.tok + 1).keys()].map(k => { const key = ex.headVector('k', l, c.oneHead, k); return { k, key, share: w[k], score: key.reduce((a, v, i) => a + v * c.roles.q[i], 0) / Math.sqrt(key.length) }; }).sort((a, b) => b.score - a.score);
    }
    c.head = h;
    c.weights = ex.attnRow(l, h, c.tok);
    c.best = c.weights.indexOf(Math.max(...c.weights));
    if (!text) { // share of the most-watched patch, and the layer where that is largest
      const peak = w => { let b = 1; for (let k = 1; k < w.length; k++) if (w[k] > w[b]) b = k; return b; };
      c.best = peak(c.weights);
      c.sharpest = Array.from({ length: layers }, (_, i) => { const w = ex.attnRow(i, h, c.tok); return { l: i, v: w[peak(w)] }; }).reduce((a, b) => (b.v > a.v ? b : a));
    }
    c.headName = h < 0 ? `The average of all ${ex.dims.H} heads` : `Head ${h}`;
  } else if (phase === 'mlp') {
    c.acts = ex.mlpRow(l, c.tok);
    [c.peek, c.peekBefore] = [l + 1, l].map(i => (i ? name(ex.readout(i, c.tok)[0][0]) : ''));
    c.topNeurons = [...c.acts.keys()].sort((a, b) => c.acts[b] - c.acts[a]).slice(0, 4).map(i => ({ i, v: c.acts[i], words: dict ? dict.outputs(l, i, F).map(name) : [] }));
  } else {
    if (phase !== 'output') c.input = ex.residRow('res', 0, c.tok);
    if (phase === 'wrap' && !text) { // the layer where [CLS] looks most sharply, averaged over heads
      const peak = i => Math.max(...ex.attnRow(i, -1, 0).slice(1));
      c.sharpest = { l: [...Array(layers).keys()].reduce((a, b) => (peak(b) > peak(a) ? b : a)) };
      c.weights = ex.attnRow(c.sharpest.l, -1, 0);
    }
    c.final = ex.residRow('res', layers, c.tok);
    c.finals = ex.readout(layers, c.tok).map(([s, v]) => [name(s), v]);
    c.guesses = Array.from({ length: layers }, (_, i) => ex.readout(i + 1, c.tok)[0]).map(([s, v]) => [name(s), v]);
  }
  if (phase === 'attn' || phase === 'mlp') {
    c.before = ex.residRow('res', l, c.tok); c.middle = ex.residRow('mid', l, c.tok); c.after = ex.residRow('res', l + 1, c.tok);
  }
  return c;
}

const details = (title, body) => `<details><summary>${title}</summary><div>${body}</div></details>`;
function check(phase, c) {
  const k = CHECKS[phase](c), id = `${c.ex.kind}-${phase}`, got = L.answered[id];
  return `<div class="check" data-id="${id}"><b>Quick check</b><p>${k.q}</p><div class="row">${k.a.map((s, i) => `<button data-a="${i}" class="${got === undefined ? '' : i === k.ok ? 'right' : i === got ? 'wrong' : ''}">${s}</button>`).join('')}</div>${got === undefined ? '' : `<p>${got === k.ok ? 'Right.' : 'Not quite.'} ${k.why}</p>`}</div>`;
}
const bulb = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg>';

// The prediction of a step, unless autoplay runs or it was already made for another layer or token.
function pending(app, step, phase) {
  const ask = step[2]?.ask;
  if (!ask || app.tour) return null;
  const { S } = app, id = `${S.exId}-${phase}-${L.step}`, at = `${S.stage}-${S.tok}-${S.head}`, got = L.asked[id];
  if (got && got.at !== at) return null;
  return { ask, id, at, got };
}

export function renderLesson(app) {
  const { ex, S } = app, layers = ex.dims.L, phase = phaseNow(app), l = layerOf(S.stage, layers), c = context(app, phase, l);
  if (!c) return;
  const steps = STEPS[ex.kind][phase](c), kind = `${ex.kind}-${phase}`, key = `${kind}-${l}-${S.exId}`;
  let play = false;
  if (key !== L.key) { // a different part of the model: choose where its lesson opens
    L.key = key;
    L.step = L.end ? steps.length - 1 : L.met.has(kind) || app.tour ? PAYOFF[phase] : 0;
    L.knob = undefined;
    play = true;
  }
  L.end = false;
  if (!app.tour) L.met.add(kind);
  L.step = app.tour ? PAYOFF[phase] : Math.min(L.step, steps.length - 1);
  c.knob = L.knob;
  L.c = c; L.phase = phase;

  const now = CHAPTERS.findIndex(x => x.phase === phase), chapter = L.chapter;
  $('chapters').innerHTML = CHAPTERS.map((x, i) => `<button data-c="${i}" aria-pressed="${i === now}" aria-label="Chapter ${i + 1}: ${x.name}"><span>${i + 1}</span><em>${x.name}</em></button>`).join('');
  $('chapters').querySelectorAll('button').forEach(b => { b.onclick = () => openChapter(app, CHAPTERS[b.dataset.c].phase); });
  if (chapter !== now) L.chapter = now;
  $('rail').innerHTML = rail(app);
  if (S.guide) { $('heretitle').textContent = phase === 'intro' ? 'Introduction' : 'Conclusion'; $('inside').innerHTML = ''; }

  const step = steps[L.step], last = L.step === steps.length - 1, wait = pending(app, step, phase), open = wait && !wait.got;
  const [title, text] = app.tour ? (TOUR[phase]?.(c) ?? step) : open && step[2].before ? step[2].before : step;
  const onward = { intro: 'Next: numbers', embed: 'Next: attention', attn: 'Next: neurons', mlp: l === layers - 1 ? 'Next: the answer' : l === 0 ? `Run the other ${layers - 1} layers` : `Next: layer ${l + 1}`, output: 'Next: conclusion', wrap: 'Start again' }[phase];
  L.hold = open;
  $('stepno').textContent = app.tour ? `Running the layers · part ${S.stage + 1} of ${2 * layers + 2}${app.playing ? '' : ' · paused'}` : `${CHAPTERS[now].name} · step ${L.step + 1} of ${steps.length}`;
  $('steptitle').textContent = title;
  $('steptext').innerHTML = text;
  $('scene').setAttribute('aria-label', `${title}. Animated picture.`);
  renderAsk(app, wait);
  renderKnob(app.tour ? null : step[2]?.knob);
  renderPace(app);
  $('dots').innerHTML = steps.map((s, i) => `<button data-i="${i}" aria-label="Step ${i + 1}" aria-pressed="${i === L.step}"></button>`).join('');
  $('dots').querySelectorAll('button').forEach(b => { b.onclick = () => go(app, +b.dataset.i); });
  $('dots').hidden = app.tour;
  $('caption').classList.toggle('touring', app.tour);
  $('stepnext').textContent = app.tour ? (app.playing ? 'Pause' : 'Continue') : open ? 'Show me' : last ? onward : 'Next';
  $('stepback').disabled = app.tour ? S.stage === 0 : L.step === 0 && phase === 'intro';
  $('stepnext').onclick = () => {
    if (app.tour) return app.toggle();
    if (open) answer(app, wait, -1);
    else if (!last) go(app, L.step + 1);
    else if (phase === 'intro') app.jump(0);
    else if (phase === 'output') app.guide('wrap');
    else if (phase === 'wrap') { L.met.clear(); L.asked = {}; L.guesses = {}; openChapter(app, 'intro'); }
    else if (phase === 'mlp' && l === 0 && layers > 1) app.play(true, true);
    else app.jump(S.stage + 1);
  };
  $('stepback').onclick = () => {
    if (app.tour) return app.nudge(-1);
    if (L.step) return go(app, L.step - 1);
    L.end = true; // arrive at the end of the part before
    if (phase === 'embed') app.guide('intro'); else if (phase === 'wrap') app.jump(S.stage); else app.jump(S.stage - 1);
  };
  $('replay').onclick = () => run(app);

  // Text below the picture. Rebuilt only when it changes, so open sections stay open.
  const story = S.guide ? null : chapterStory(app, phase, l);
  $('instory').hidden = !story;
  if (story) $('instory').innerHTML = `<b>In our story</b><p>${story.text}</p>${story.show ? `<button id="showlink">Show me layer ${story.show.l}, head ${story.show.h}</button>` : ''}`;
  if (story?.show) $('showlink').onclick = () => {
    const { l: at, h, tok } = story.show;
    L.met.add(kind); L.key = '';
    Object.assign(S, { head: h, tok, colorBy: 'attention' });
    app.jump(2 * at + 1); app.redraw(false);
  };
  const idea = IDEAS[ex.kind][phase], wrong = MISTAKES[phase], recap = RECAP[ex.kind];
  const html = `<aside class="idea">${bulb}<div><b>${idea[0]}</b><p>${idea[1]}</p></div></aside>`
    + (wrong ? `<aside class="mistake"><b>Easy to get wrong</b><p class="no">${wrong[0]}</p><p class="yes">${wrong[1]}</p></aside>` : '')
    + (phase === 'intro' ? `<div class="recap"><b>At the end you can answer</b><ol>${recap.map(([s]) => `<li>${s}</li>`).join('')}</ol></div>` : '')
    + (phase === 'wrap' ? `<div class="recap"><b>Can you answer these now?</b>${recap.map(([s, a]) => details(s, `<p>${a}</p>`)).join('')}</div>${['embed', 'attn', 'mlp', 'output'].map(k => check(k, c)).join('')}<div class="recap next"><b>Where to go next</b>${NEXT[ex.kind]}<button data-other>${ex.kind === 'text' ? 'See it work on an image' : 'See it work on text'}</button></div>` : '')
    + (phase === 'output' ? `<aside class="idea">${bulb}<div><b>Is there an answer after every layer?</b>${ONCE}</div></aside>` : '')
    + (S.guide ? '' : check(phase, c) + `<div class="more"><b>Go deeper</b>${MORE[phase].map(([a, b]) => details(a, b(c))).join('')}</div>`);
  if (html !== L.html) {
    const open = L.kind === kind ? [...$('beyond').querySelectorAll('details')].map(d => d.open) : [];
    L.html = html; L.kind = kind;
    $('beyond').innerHTML = html;
    $('beyond').querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; });
    $('beyond').querySelector('[data-other]')?.addEventListener('click', () => { app.mode(ex.kind === 'text' ? 'vision' : 'text'); toLesson(); });
    $('beyond').querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { L.answered[b.closest('.check').dataset.id] = +b.dataset.a; renderLesson(app); }; });
  }
  play ? run(app) : L.hold ? hold(app) : draw(app);
}

export const toLesson = () => $('lesson').scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
function openChapter(app, phase) {
  L.key = ''; L.met.delete(`${app.ex.kind}-${phase}`);
  const stage = { embed: 0, attn: 1, mlp: 2, output: 2 * app.ex.dims.L + 1 }[phase];
  stage === undefined ? app.guide(phase) : app.jump(stage);
}

// Where we are in the model: one mark per block, lit up to the current one.
function rail({ ex, S }) {
  const n = 2 * ex.dims.L + 1, at = S.guide === 'intro' ? -1 : S.guide ? n + 1 : S.stage;
  return [...Array(n + 1).keys()].map(s => `<i class="${s === 0 || s === n ? 'end' : s % 2 ? 'attn' : 'mlp'}${s < at ? ' done' : ''}${s === at ? ' now' : ''}"></i>`).join('');
}

function renderAsk(app, wait) {
  const box = $('ask');
  box.hidden = !wait || wait.got?.pick === -1;
  if (box.hidden) { box.innerHTML = ''; return; }
  const { ask, got } = wait, mark = i => (!got ? '' : ask.ok < 0 ? (i === got.pick ? 'picked' : '') : i === ask.ok ? 'right' : i === got.pick ? 'wrong' : '');
  box.innerHTML = `<b>${ask.q}</b><div class="row">${ask.a.map((s, i) => `<button data-p="${i}" class="${mark(i)}"${got ? ' disabled' : ''}>${s}</button>`).join('')}</div>${got && ask.why ? `<p>${got.pick === ask.ok ? 'Right.' : 'Not this time.'} ${ask.why}</p>` : ''}`;
  if (!got) box.querySelectorAll('button').forEach(b => { b.onclick = () => answer(app, wait, +b.dataset.p); });
}
function answer(app, { ask, id, at }, pick) {
  L.asked[id] = { at, pick };
  if (ask.id === 'guess') { // no right answer: go on and compare with the model
    if (pick >= 0) L.guesses[app.S.exId] = ask.a[pick]; else delete L.guesses[app.S.exId];
    return go(app, L.step + 1);
  }
  renderLesson(app);
  run(app);
}

// Speed of a run, and a way out of it into the steps of the layer on screen.
function renderPace(app) {
  $('pace').hidden = !app.tour;
  if (!app.tour) return;
  $('pace').innerHTML = `<div class="seg" role="group" aria-label="Speed">${['Slow', 'Normal', 'Fast'].map(p => `<button data-pace="${p}" aria-pressed="${p === app.pace}">${p}</button>`).join('')}</div>${app.playing ? '' : '<button data-steps>See the steps of this part</button>'}`;
  $('pace').querySelectorAll('[data-pace]').forEach(b => { b.onclick = () => app.setPace(b.dataset.pace); });
  $('pace').querySelector('[data-steps]')?.addEventListener('click', () => { L.key = ''; L.met.delete(`${app.ex.kind}-${phaseNow(app)}`); app.jump(app.S.stage); });
}

function renderKnob(k) {
  $('knob').hidden = !k;
  if (!k) return;
  const s = $('knobrange'), v = L.knob ?? k.value, say = x => { $('knobsay').textContent = k.say(x); s.setAttribute('aria-valuetext', k.say(x)); };
  $('knoblabel').textContent = k.label;
  Object.assign(s, { min: k.min, max: k.max, step: k.step });
  s.value = v;
  say(v);
  s.oninput = () => { cancelAnimationFrame(L.raf); L.knob = L.c.knob = +s.value; L.t = 1; say(L.knob); draw(L.app); };
}

function go(app, i) { L.step = i; L.t = 0; L.knob = undefined; renderLesson(app); if (!L.hold) run(app); }

// Uses the context of the last render, so a frame only draws and phones keep up.
function draw(app) {
  L.app = app;
  if (!L.c || L.c.ex !== app.ex) return;
  SCENES[L.c.ex.kind][L.phase][L.step](new Pen($('scene')), L.c, L.t);
}
function hold(app) { cancelAnimationFrame(L.raf); L.t = 0; draw(app); } // wait for the prediction

function run(app) {
  if (L.hold) return hold(app);
  cancelAnimationFrame(L.raf);
  if (reduceMotion.matches) { L.t = 1; draw(app); return; }
  const t0 = performance.now(), length = app.tour && app.pace === 'Fast' ? DURATION / 2 : DURATION;
  const frame = now => {
    L.t = Math.max(0, Math.min(1, (now - t0) / length));
    draw(app);
    if (L.t < 1) L.raf = requestAnimationFrame(frame);
  };
  L.t = 0;
  L.raf = requestAnimationFrame(frame);
}

// One step back or ahead; during a run, one part.
export function move(app, by) { app.tour ? app.nudge(by) : $(by > 0 ? 'stepnext' : 'stepback').click(); }

// Swipe the picture to move between steps.
export function bindLesson(app) {
  const c = $('scene');
  let from = null;
  c.onpointerdown = e => { from = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; };
  c.onpointercancel = () => { from = null; };
  c.onpointerup = e => {
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    from = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > 2 * Math.abs(dy)) move(app, dx < 0 ? 1 : -1);
  };
}
