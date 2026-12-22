// Panels. Each render function reads the shared app state and redraws one part of the page.

import { BASE, cssVar, heat } from './colors.js';
import { layerOf, lensIndex, phaseOf } from './data.js';
import { drawResidual } from './grid.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const shown = s => JSON.stringify(s).slice(1, -1); // make whitespace in tokens visible
export const short = s => String(s).split(',')[0];
const tip = $('tip');

export function showTip(e, html) {
  tip.innerHTML = html;
  tip.style.display = 'block';
  tip.style.left = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14))}px`;
  const below = e.clientY + 16; // above the finger or pointer when there is no room below
  tip.style.top = `${below + tip.offsetHeight + 8 > innerHeight ? Math.max(8, e.clientY - tip.offsetHeight - 24) : below}px`;
}
export const hideTip = () => { tip.style.display = 'none'; };

export function normalise(v, skipFirst) {
  let mx = 1e-9;
  for (let i = skipFirst ? 1 : 0; i < v.length; i++) mx = Math.max(mx, v[i]);
  return Array.from(v, x => Math.max(0, x) / mx);
}

// Per-token values used to colour the input.
function tokenValues({ ex, S }) {
  const l = layerOf(S.stage, ex.dims.L), T = ex.dims.T;
  if (S.colorBy === 'attention') return ex.attnRow(l, S.head, S.tok);
  if (S.colorBy === 'neuron' && S.pinned) return Float32Array.from({ length: T }, (_, t) => ex.mlpAt(S.pinned.l, t, S.pinned.f));
  return Float32Array.from(ex.mlp_mean_abs[l]);
}

// ------------------------------------------------------------------ input
export function renderInput(app) {
  const { ex, S } = app, box = $('inputview'), v = tokenValues(app), l = layerOf(S.stage, ex.dims.L), what = ex.kind === 'text' ? 'token' : 'patch';
  $('inputkey').textContent = {
    activity: `average neuron activity on each ${what} in layer ${l}`,
    attention: `how much attention each ${what} gets from the selected one in layer ${l}`,
    neuron: S.pinned ? `how hard neuron ${S.pinned.f} of layer ${S.pinned.l} fires on each ${what}` : '',
  }[S.colorBy];
  if (ex.kind === 'text') {
    const n = normalise(v, S.colorBy === 'attention');
    box.innerHTML = ex.tokens.map((s, i) => {
      const c = heat(n[i]);
      return `<button class="tok${i === S.tok ? ' sel' : ''}" data-t="${i}" style="background:rgb(${c});color:${n[i] > 0.55 ? 'var(--bg)' : 'var(--ink)'}" title="${v[i].toFixed(3)}">${esc(s)}</button>`;
    }).join('') + `<span class="tok pred" title="The model's next-token prediction">→${esc(ex.prediction())}</span>`;
    box.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => app.select(+b.dataset.t); });
    return;
  }
  if (!$('imgc')) {
    box.innerHTML = `<div class="imgbox"><canvas id="imgc" width="448" height="448" aria-label="Input image with patch grid"></canvas>
      <div class="imgside"><button id="clsbtn">Select [CLS] token</button><p class="note" id="imgnote"></p>
      <div class="big" id="vpred"></div><span class="lbl">final prediction</span></div></div>`;
    $('imgc').onclick = e => {
      const r = e.currentTarget.getBoundingClientRect(), g = app.ex.grid;
      const cx = Math.floor(((e.clientX - r.left) / r.width) * g), cy = Math.floor(((e.clientY - r.top) / r.height) * g);
      app.select(1 + cy * g + cx);
    };
    $('clsbtn').onclick = () => app.select(0);
  }
  drawPatches($('imgc'), app, normalise(v, true), true);
  $('vpred').textContent = short(ex.prediction());
  $('imgnote').textContent = `Following ${ex.tokens[S.tok]}. The image is cut into ${ex.grid}×${ex.grid} patches; each patch is a token, plus a [CLS] token that collects the answer.`;
}

const images = new Map();
export function image(app) {
  let im = images.get(app.ex.image);
  if (!im) { im = new Image(); im.onload = () => app.redraw(false); im.src = app.ex.image; images.set(app.ex.image, im); }
  return im.complete ? im : null;
}

// The input image with one value per patch overlaid (n[0] is [CLS] and is skipped).
function drawPatches(c, app, n, outline) {
  const x = c.getContext('2d'), g = app.ex.grid, cs = c.width / g, im = image(app);
  x.fillStyle = cssVar('--bg');
  x.fillRect(0, 0, c.width, c.height);
  if (im) x.drawImage(im, 0, 0, c.width, c.height);
  x.globalAlpha = 0.4; // dim the image so the overlay stands out
  x.fillRect(0, 0, c.width, c.height);
  x.globalAlpha = 1;
  for (let p = 0; p < g * g; p++) {
    const u = n[p + 1];
    x.fillStyle = `rgba(${heat(u)},${(u * u * 0.75).toFixed(3)})`;
    x.fillRect((p % g) * cs, Math.floor(p / g) * cs, cs, cs);
  }
  if (!outline) return;
  x.strokeStyle = cssVar('--c3');
  const t = app.S.tok;
  if (t > 0) { x.lineWidth = 4; x.strokeRect(((t - 1) % g) * cs + 2, Math.floor((t - 1) / g) * cs + 2, cs - 4, cs - 4); }
  else { x.lineWidth = 6; x.strokeRect(3, 3, c.width - 6, c.height - 6); }
}

// ------------------------------------------------------------------ neurons + residual
export function renderLayer(app, animate) {
  const { ex, S, grid } = app, l = layerOf(S.stage, ex.dims.L), ph = phaseOf(S.stage, ex.dims.L), F = ex.dims.F, vals = ex.mlpRow(l, S.tok), live = ph === 'mlp';
  // Only the panels that belong to this step are on the page.
  $('p-mlp').hidden = !live;
  $('p-attn').hidden = ph !== 'attn';
  $('p-neuron').hidden = !live && !S.pinned;
  $('p-lens').hidden = ph === 'output'; // the lesson shows the same numbers
  if (live) grid.show(vals, { threshold: S.thr, animate, ring: S.pinned?.l === l ? S.pinned.f : -1 });
  $('mlptitle').textContent = `Layer ${l} MLP neurons`;
  $('mlpsub').textContent = `${F.toLocaleString()} neurons`;
  let firing = 0, sum = 0;
  for (const v of vals) { if (v > S.thr) firing++; sum += Math.abs(v); }
  const order = [...vals.keys()].sort((a, b) => vals[b] - vals[a]).slice(0, 8);
  $('s-frac').textContent = `${((firing / F) * 100).toFixed(1)}%`;
  $('s-mean').textContent = (sum / F).toFixed(3);
  $('s-max').textContent = vals[order[0]].toFixed(2);
  $('toplist').innerHTML = order.map(i => `<button data-f="${i}">#${i} · ${vals[i].toFixed(2)}</button>`).join('');
  $('toplist').querySelectorAll('[data-f]').forEach(b => { b.onclick = () => app.pin(l, +b.dataset.f); });

  const [which, idx, title] = ph === 'embed' ? ['res', 0, 'embeddings'] : ph === 'attn' ? ['mid', l, `after L${l} attention`] : ['res', l + 1, `after L${l} MLP`];
  const resid = ex.residRow(which, idx, S.tok);
  drawResidual($('resc'), resid);
  $('restitle').textContent = `Residual stream · ${title}`;
  $('ressub').textContent = `${ex.dims.D} dims · size ${Math.hypot(...resid).toFixed(1)}`;
}

// ------------------------------------------------------------------ logit lens
export function renderLens({ ex, S }) {
  const li = lensIndex(S.stage, ex.dims.L), t = S.tok;
  $('lenssub').textContent = li === 0 ? 'from embeddings only' : `after layer ${li - 1}`;
  $('lensnote').textContent = ex.kind === 'text'
    ? `If the model were cut off here, what would it say after "${ex.tokens.slice(0, t + 1).join('').slice(-40)}"? This is our peek (the logit lens). The model itself answers only at the end.`
    : `${ex.tokens[t]} read as if the model were cut off here. This is our peek (the logit lens). The model itself answers only at the end, from [CLS].`;
  $('lens').innerHTML = ex.readout(li, t).map(([s, p]) =>
    `<div class="bar"><span>${esc(ex.kind === 'text' ? shown(s) : short(s))}</span><b style="width:${Math.max(1, p * 100)}%"></b><em>${(p * 100).toFixed(1)}%</em></div>`).join('');
}

// ------------------------------------------------------------------ attention
export function renderAttention(app) {
  const { ex, S } = app, l = layerOf(S.stage, ex.dims.L), { H, T } = ex.dims, box = $('attnbox');
  $('attntitle').textContent = `Layer ${l} attention`;
  $('attnsub').textContent = `${H} heads`;
  const pick = h => { S.head = h; S.colorBy = 'attention'; app.redraw(false); };
  if (ex.kind === 'text') {
    $('attnnote').textContent = `Where "${ex.tokens[S.tok]}" looks in this layer, one row per head; later tokens are hidden from it. Tap a row to colour the input by that head.`;
    if (!$('attnc')) box.innerHTML = '<canvas id="attnc"></canvas>';
    const c = $('attnc'), dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth || 300, lab = 44, rh = matchMedia('(pointer:coarse)').matches ? 30 : 18, h = (H + 1) * rh + 4, cw = (w - lab) / T;
    c.width = w * dpr; c.height = h * dpr; c.style.height = `${h}px`;
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    x.fillStyle = cssVar('--panel'); x.fillRect(0, 0, w, h);
    x.font = '12px "Red Hat Text", sans-serif'; x.textBaseline = 'middle';
    for (let r = -1; r < H; r++) {
      const v = ex.attnRow(l, r, S.tok), y = (r + 1) * rh;
      x.fillStyle = r === S.head ? cssVar('--c3') : cssVar('--mut');
      x.fillText(r < 0 ? 'mean' : `h${r}`, 2, y + rh / 2);
      for (let k = 0; k < T; k++) {
        x.fillStyle = k > S.tok ? `rgb(${BASE.map(c => c * 0.6)})` : `rgb(${heat(Math.sqrt(v[k]))})`;
        x.fillRect(lab + k * cw, y + 1, Math.max(1, cw - 1), rh - 2);
      }
      if (r === S.head) { x.strokeStyle = cssVar('--c3'); x.lineWidth = 2; x.strokeRect(lab - 1, y, w - lab, rh); }
    }
    const rowAt = e => Math.floor((e.clientY - c.getBoundingClientRect().top) / rh) - 1;
    c.onclick = e => pick(Math.max(-1, Math.min(H - 1, rowAt(e))));
    c.onpointermove = e => {
      const r = rowAt(e), k = Math.floor((e.clientX - c.getBoundingClientRect().left - lab) / cw);
      if (k < 0 || k >= T || r >= H) return hideTip();
      showTip(e, `${r < 0 ? 'mean of heads' : `head ${r}`} → ${esc(shown(ex.tokens[k]))}<br><b>${(ex.attnRow(l, r, S.tok)[k] * 100).toFixed(1)}%</b>`);
    };
    c.onpointerleave = hideTip;
    return;
  }
  const heads = ex.hasHeads(S.tok) ? [-1, ...Array(H).keys()] : [-1];
  $('attnnote').textContent = heads.length > 1
    ? 'Where [CLS] looks across the image in this layer: the mean and each head. Tap one to colour the image by it.'
    : 'Where the selected patch looks across the image (mean over heads). Per-head maps are kept for [CLS].';
  box.innerHTML = `<div class="thumbs">${heads.map(h => `<figure data-h="${h}" class="${h === S.head ? 'on' : ''}"><canvas width="112" height="112"></canvas><figcaption>${h < 0 ? 'mean' : `head ${h}`}</figcaption></figure>`).join('')}</div>`;
  box.querySelectorAll('figure').forEach(fg => {
    const h = +fg.dataset.h, n = normalise(ex.attnRow(l, h, S.tok), true).map(Math.sqrt);
    drawPatches(fg.querySelector('canvas'), app, n, false);
    fg.onclick = () => pick(h);
  });
}

// ------------------------------------------------------------------ pinned neuron
export function renderNeuron({ ex, S, dict }) {
  const p = S.pinned, body = $('nbody');
  $('unpin').hidden = !p;
  if (!p) {
    $('ntitle').textContent = 'Pinned neuron';
    $('nnote').textContent = 'Tap any square in the neuron grid, or one of the strongest neurons, to follow it across the whole input.';
    body.innerHTML = '';
    return;
  }
  const T = ex.dims.T, v = Array.from({ length: T }, (_, t) => ex.mlpAt(p.l, t, p.f)), mx = Math.max(...v, 1e-6);
  $('ntitle').textContent = `Layer ${p.l} · neuron ${p.f}`;
  $('nnote').textContent = `Fires on ${v.filter(a => a > S.thr).length} of ${T} tokens above ${S.thr.toFixed(2)}. Peak ${mx.toFixed(2)} on ${shown(ex.tokens[v.indexOf(mx)])}.`;
  const rows = ex.kind === 'text' ? [...v.keys()] : [...v.keys()].sort((a, b) => v[b] - v[a]).slice(0, 8);
  const outs = dict ? dict.outputs(p.l, p.f, ex.dims.F) : [];
  body.innerHTML = `<p class="lbl">${ex.kind === 'text' ? 'Activation on each token' : 'Patches where it fires hardest'}</p>
    <div class="bars">${rows.map(t => `<div class="bar"><span>${esc(ex.tokens[t])}</span><b class="hot" style="width:${Math.max(0.5, (Math.max(0, v[t]) / mx) * 100)}%"></b><em>${v[t].toFixed(2)}</em></div>`).join('')}</div>
    ${outs.length ? `<p class="lbl">When it fires, it pushes the output toward</p><div class="chiprow">${outs.map(s => `<span>${esc(ex.kind === 'text' ? shown(s) : short(s))}</span>`).join('')}</div>` : ''}`;
}

export function neuronTip({ ex, S, dict }, i) {
  const l = layerOf(S.stage, ex.dims.L), outs = dict ? dict.outputs(l, i, ex.dims.F).slice(0, 3) : [];
  return `Layer ${l} · neuron ${i}<br>activation <b>${ex.mlpAt(l, S.tok, i).toFixed(3)}</b>${outs.length ? `<br>pushes toward: ${outs.map(s => esc(JSON.stringify(ex.kind === 'text' ? s : short(s)))).join(', ')}` : ''}`;
}
