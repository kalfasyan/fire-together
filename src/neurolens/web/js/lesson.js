// The guided lesson under the model diagram: picks the scene for the current part, plays it, and
// keeps captions, idea boxes and expandable sections in step with it.

import { layerOf, phaseOf } from './data.js';
import { CHAPTERS, CHECKS, IDEAS, MORE, ONCE, RECAP, STEPS } from './lessons.js';
import { Pen } from './pen.js';
import { chapterStory } from './story.js';
import { SCENES } from './scenes.js';
import { $, esc, image, short, shown } from './views.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const PAYOFF = { embed: 0, attn: 3, mlp: 1, output: 0 }; // where to open a part the student has already met
const DURATION = 2600;
const L = { key: '', step: 0, t: 1, raf: 0, met: new Set(), html: '', answered: {} };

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
  c.tok = phase === 'output' && !text ? 0 : S.tok;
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
    const h = ex.hasHeads(c.tok) ? S.head : -1;
    c.weights = ex.attnRow(l, h, c.tok);
    c.best = c.weights.indexOf(Math.max(...c.weights));
    if (text) { // one head's own lists; for the average view, the head that listens hardest to another token
      const others = i => { const w = ex.attnRow(l, i, c.tok); let b = 0; for (let k = 1; k < w.length; k++) if (k !== c.tok) b = Math.max(b, w[k]); return b; };
      c.oneHead = h >= 0 ? h : [...Array(ex.dims.H).keys()].reduce((a, b) => (others(b) > others(a) ? b : a));
      c.roles = Object.fromEntries(['q', 'k', 'v'].map(r => [r, ex.headVector(r, l, c.oneHead, c.tok)]));
      const w = ex.attnRow(l, c.oneHead, c.tok);
      c.matches = [...Array(c.tok + 1).keys()].map(k => { const key = ex.headVector('k', l, c.oneHead, k); return { k, key, share: w[k], score: key.reduce((a, v, i) => a + v * c.roles.q[i], 0) / Math.sqrt(key.length) }; }).sort((a, b) => b.score - a.score);
    }
    if (!text) { // share of the most-watched patch, and the layer where that is largest
      const peak = w => { let b = 1; for (let k = 1; k < w.length; k++) if (w[k] > w[b]) b = k; return b; };
      c.best = peak(c.weights);
      c.sharpest = Array.from({ length: layers }, (_, i) => { const w = ex.attnRow(i, h, c.tok); return { l: i, v: w[peak(w)] }; }).reduce((a, b) => (b.v > a.v ? b : a));
    }
    c.averaged = h < 0;
    c.headName = h < 0 ? `The average of all ${ex.dims.H} heads` : `Head ${h}`;
  } else if (phase === 'mlp') {
    c.acts = ex.mlpRow(l, c.tok);
    c.topNeurons = [...c.acts.keys()].sort((a, b) => c.acts[b] - c.acts[a]).slice(0, 4).map(i => ({ i, v: c.acts[i], words: dict ? dict.outputs(l, i, F).map(name) : [] }));
  } else {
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
  return `<div class="check"><b>Quick check</b><p>${k.q}</p><div class="row">${k.a.map((s, i) => `<button data-a="${i}" class="${got === undefined ? '' : i === k.ok ? 'right' : i === got ? 'wrong' : ''}">${s}</button>`).join('')}</div>${got === undefined ? '' : `<p>${got === k.ok ? 'Right.' : 'Not quite.'} ${k.why}</p>`}</div>`;
}
const bulb = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg>';

export function renderLesson(app) {
  const { ex, S } = app, layers = ex.dims.L, phase = phaseOf(S.stage, layers), l = layerOf(S.stage, layers), c = context(app, phase, l);
  if (!c) return;
  const steps = STEPS[ex.kind][phase](c), kind = `${ex.kind}-${phase}`, key = `${kind}-${l}`;
  let play = false;
  if (key !== L.key) { // a different part of the model: choose where its lesson opens
    L.key = key;
    L.step = L.met.has(kind) || (app.playing && phase !== 'output') ? PAYOFF[phase] : 0;
    play = true;
  }
  if (!app.playing) L.met.add(kind);
  L.step = Math.min(L.step, steps.length - 1);

  const now = CHAPTERS.findIndex(x => x.phase === phase);
  $('chapters').innerHTML = CHAPTERS.map((x, i) => `<button data-c="${i}" aria-pressed="${i === now}"><span>${i + 1}</span>${x.name}</button>`).join('');
  $('chapters').querySelectorAll('button').forEach(b => { b.onclick = () => { L.key = ''; L.met.delete(`${ex.kind}-${CHAPTERS[b.dataset.c].phase}`); app.jump([0, 1, 2, 2 * layers + 1][b.dataset.c]); }; });

  const last = L.step === steps.length - 1;
  const onward = { embed: 'Next: attention', attn: 'Next: neurons', mlp: l === layers - 1 ? 'Next: the answer' : l === 0 ? `Run the other ${layers - 1} layers` : `Next: layer ${l + 1}`, output: 'Start again' }[phase];
  $('stepno').textContent = `Step ${L.step + 1} of ${steps.length}`;
  $('steptitle').textContent = steps[L.step][0];
  $('steptext').innerHTML = steps[L.step][1];
  $('scene').setAttribute('aria-label', `${steps[L.step][0]}. Animated picture.`);
  $('dots').innerHTML = steps.map((s, i) => `<button data-i="${i}" aria-label="Step ${i + 1}: ${s[0]}" aria-pressed="${i === L.step}"></button>`).join('');
  $('dots').querySelectorAll('button').forEach(b => { b.onclick = () => go(app, +b.dataset.i); });
  $('stepnext').textContent = last ? onward : 'Next';
  $('stepback').disabled = L.step === 0 && S.stage === 0;
  $('stepnext').onclick = () => {
    if (!last) go(app, L.step + 1);
    else if (phase === 'output') { L.key = ''; L.met.clear(); app.jump(0); } else if (phase === 'mlp' && l === 0 && layers > 1) app.play(true);
    else app.jump(S.stage + 1);
  };
  $('stepback').onclick = () => (L.step ? go(app, L.step - 1) : app.jump(S.stage - 1));
  $('replay').onclick = () => run(app);

  // Text below the picture. Rebuilt only when it changes, so open sections stay open.
  const story = chapterStory(app, phase, l);
  $('instory').innerHTML = `<b>In our story</b><p>${story.text}</p>${story.show ? `<button id="showlink">Show me layer ${story.show.l}, head ${story.show.h}</button>` : ''}`;
  if (story.show) $('showlink').onclick = () => {
    const { l: at, h, tok } = story.show;
    L.met.add(kind); L.key = '';
    Object.assign(S, { head: h, tok, colorBy: 'attention' });
    app.jump(2 * at + 1); app.redraw(false);
  };
  const idea = IDEAS[ex.kind][phase];
  const html = `<aside class="idea">${bulb}<div><b>${idea[0]}</b><p>${idea[1]}</p></div></aside>`
    + (phase === 'output' ? `<aside class="idea">${bulb}<div><b>Is there an answer after every layer?</b>${ONCE}</div></aside><div class="recap"><b>The whole story</b><ol>${RECAP[ex.kind].map(s => `<li>${s}</li>`).join('')}</ol></div>` : '')
    + check(phase, c) + `<div class="more"><b>Go deeper</b>${MORE[phase].map(([a, b]) => details(a, b(c))).join('')}</div>`;
  if (html !== L.html) {
    const open = L.kind === kind ? [...$('beyond').querySelectorAll('details')].map(d => d.open) : [];
    L.html = html; L.kind = kind;
    $('beyond').innerHTML = html;
    $('beyond').querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; });
    $('beyond').querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { L.answered[kind] = +b.dataset.a; renderLesson(app); }; });
  }
  play ? run(app) : draw(app);
}

function go(app, i) { L.step = i; L.t = 0; renderLesson(app); run(app); }

function draw(app) {
  const { ex, S } = app, phase = phaseOf(S.stage, ex.dims.L), c = context(app, phase, layerOf(S.stage, ex.dims.L));
  if (!c) return;
  const p = new Pen($('scene'));
  SCENES[ex.kind][phase][L.step](p, c, L.t);
}

function run(app) {
  cancelAnimationFrame(L.raf);
  if (reduceMotion.matches) { L.t = 1; draw(app); return; }
  const t0 = performance.now(), length = app.playing && phaseOf(app.S.stage, app.ex.dims.L) !== 'output' ? 500 : DURATION;
  const frame = now => {
    L.t = Math.max(0, Math.min(1, (now - t0) / length));
    draw(app);
    if (L.t < 1) L.raf = requestAnimationFrame(frame);
  };
  L.t = 0;
  L.raf = requestAnimationFrame(frame);
}
