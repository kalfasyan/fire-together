// The model in 3D: layers stand along the depth axis, with one lane per token running through them.
// Only the open layer shows its two plates; the others are glass frames, so the picture stays readable.
// Attention plates show whom the selected token looks at; neuron plates show activity per token.
// Plain canvas with a small projection, so there is no 3D library to load.

import { BASE, heat, mix } from './colors.js';
import { layerOf, phaseOf } from './data.js';
import { C, Pen, css, lerp } from './pen.js';
import { $, image, normalise, short, shown } from './views.js';

const view = { yaw: -0.98, pitch: 0.26, focus: 0, raf: 0, plates: [], placed: false };
const GAP = 0.45, AHEAD = 5, BEHIND = 4; // room per block, and extra before and after the selected plate
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const step = v => Math.max(0, Math.min(1, v));

export function render3d(app, animate) {
  cancelAnimationFrame(view.raf);
  const from = view.focus, to = app.S.stage, t0 = performance.now();
  if (!animate || reduceMotion.matches || from === to) { view.focus = to; draw(app); return; }
  const frame = now => {
    const u = step((now - t0) / 380);
    view.focus = lerp(from, to, u * u * (3 - 2 * u));
    draw(app);
    if (u < 1) view.raf = requestAnimationFrame(frame); else view.focus = to;
  };
  view.raf = requestAnimationFrame(frame);
}

function draw(app) {
  const { ex, S } = app, { L, T } = ex.dims, text = ex.kind === 'text', last = 2 * L + 1, p = new Pen($('solid')), now = S.stage, phase = phaseOf(now, L);
  if (!view.placed) { view.placed = true; if (p.narrow) Object.assign(view, { yaw: -0.8, pitch: 0.85 }); } // a phone is taller: look down along the layers
  const g = ex.grid, size = text ? Math.min(12, Math.max(5, T * 0.8)) : 9, cell = text ? size / T : size / g, half = size / 2, high = text ? Math.max(1.6, Math.min(2.4, cell * 1.6)) / 2 : half;
  const X = s => GAP * s + AHEAD * step(s - view.focus + 1) + BEHIND * step(s - view.focus);
  // Centre of token k in its plate: text tokens stand side by side, patches form the image, [CLS] sits above it.
  const at = k => (text ? [0, half - (k + 0.5) * cell] : k ? [half - (Math.floor((k - 1) / g) + 0.5) * cell, half - (((k - 1) % g) + 0.5) * cell] : [half + 1.1, 0]);

  // Projection: turn, tilt, mild perspective, then fit to the canvas.
  const mid = X(last) / 2, cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  const raw = ([x, y, z]) => { const a = x - mid, u = a * cy + z * sy, w = -a * sy + z * cy, f = 70 / (70 + y * sp + w * cp); return [u * f, (w * sp - y * cp) * f]; };
  const top = text ? high + 1.4 : half + 1.7, corners = [];
  for (const x of [0, X(last)]) for (const y of [-high - 0.9, top]) for (const z of [-half, half]) corners.push(raw([x, y, z]));
  const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const padL = p.narrow ? 12 : text ? 58 : 14, padR = p.narrow ? 40 : 114, k = Math.min((p.W - padL - padR) / w, (p.H - 46) / h), ox = padL + (p.W - padL - padR - w * k) / 2, oy = 20 + (p.H - 46 - h * k) / 2;
  const at2 = q => { const [a, b] = raw(q); return [ox + (a - x0) * k, oy + (b - y0) * k]; };
  const quad = (x, y, z, hy, hz) => [at2([x, y + hy, z + hz]), at2([x, y + hy, z - hz]), at2([x, y - hy, z - hz]), at2([x, y - hy, z + hz])];
  const trace = q => { p.x.beginPath(); q.forEach(c => p.x.lineTo(...c)); p.x.closePath(); };
  const fill = (q, color) => { trace(q); p.x.fillStyle = color; p.x.fill(); };
  const outline = (q, color, lw) => { trace(q); p.x.strokeStyle = color; p.x.lineWidth = lw; p.x.stroke(); };
  const lane = (t, a, b, color, lw) => { const [y, z] = at(t); p.line(...at2([a, y, z]), ...at2([b, y, z]), color, lw); };
  const lanes = text ? [...Array(T).keys()] : [0, ...(S.tok ? [S.tok] : [])];

  const labels = []; // drawn last, on top of everything
  view.plates = [];
  for (let s = last; s >= 0; s--) { // far plates first
    const x = X(s), l = layerOf(s, L), kind = phaseOf(s, L), on = s === now, open = (kind === 'attn' || kind === 'mlp') && (phase === 'attn' || phase === 'mlp') && l === layerOf(now, L);
    const frame = quad(x, 0, 0, high, half), ghost = !open && (kind === 'attn' || kind === 'mlp');
    if (ghost && kind === 'mlp') continue; // one frame stands for a closed layer
    view.plates.unshift({ s, q: frame });
    if (kind === 'output') {
      const [y, z] = at(text ? S.tok : 0), c = at2([x, y, z]), word = ex.readout(L, text ? S.tok : 0)[0][0];
      labels.push(() => p.chip(text ? shown(word).trim() || '␣' : short(word), Math.min(c[0] + 54, p.W - 54), c[1], 104, { on: s === now, h: 30 }));
      view.plates[0].q = [[-52, -18], [52, -18], [52, 18], [-52, 18]].map(([a, b]) => [Math.min(c[0] + 54, p.W - 54) + a, c[1] + b]);
    } else if (kind === 'embed' && !text) {
      const im = image(app);
      if (im) p.fade(on ? 1 : 0.75, () => { // the input image, sheared onto its plate
        const [a, b, , d] = frame, n = im.naturalWidth, r = p.x.getTransform();
        p.x.transform((b[0] - a[0]) / n, (b[1] - a[1]) / n, (d[0] - a[0]) / n, (d[1] - a[1]) / n, a[0], a[1]);
        p.x.drawImage(im, 0, 0); p.x.setTransform(r);
      });
    } else if (ghost) {
      p.fade(0.35, () => fill(frame, C.panel));
    } else {
      const v = kind === 'embed' ? null : kind === 'attn' ? normalise(ex.attnRow(l, ex.hasHeads(S.tok) ? S.head : -1, S.tok), true) : normalise(ex.mlp_mean_abs[l], true);
      p.fade(on ? 1 : 0.6, () => { for (let t = text ? 0 : 1; t < T; t++) { const [y, z] = at(t); fill(quad(x, y, z, text ? high : cell * 0.46, cell * 0.46), v ? `rgb(${heat(kind === 'attn' ? Math.sqrt(Math.min(1, v[t])) : Math.min(1, v[t]))})` : css(mix(BASE, [255, 255, 255], 0.12))); } });
    }
    if (kind !== 'output') p.fade(on ? 1 : open ? 0.8 : 0.5, () => outline(frame, on ? C.now : open ? (kind === 'attn' ? C.attn : C.mlp) : C.mut, on ? 3 : open ? 2 : 1));
    const [sy1, sz] = at(S.tok); // the selected token's cell on every plate
    if (kind !== 'output' && !ghost) p.fade(on ? 1 : 0.7, () => outline(quad(x, sy1, sz, text ? high : cell * 0.5, cell * 0.5), C.now, on ? 2.5 : 1.2));
    if (open) { // under the plate's lowest corner: attention to the left of it, neurons to the right
      const c = at2([x, -high, half]), attn = kind === 'attn';
      labels.push(() => p.text(`Layer ${l} ${attn ? 'attention' : 'neurons'}`, Math.max(attn ? 104 : 4, c[0] + (attn ? 12 : 0)), c[1] + 14, { size: 13, align: attn ? 'right' : 'left', bold: on, color: on ? C.now : C.ink }));
    } else if (kind === 'attn' && (l === 0 || (!p.narrow && (l === L - 1 || l % 4 === 0)))) {
      const c = at2([x + 0.5, -high - 0.55, -half]);
      labels.push(() => p.text(`L${l}`, ...c, { size: 12, align: 'center', color: C.mut }));
    }
    // Lanes into this plate; on an attention plate, the crossings that carry information.
    if (s) {
      const a = X(kind === 'attn' && s > 1 && !(layerOf(s - 1, L) === layerOf(now, L) && phase !== 'embed' && phase !== 'output') ? s - 2 : kind === 'output' && phase === 'output' ? s - 2 : s - 1);
      for (const t of lanes) p.fade(t === S.tok ? 1 : 0.5, () => lane(t, a, x, t === S.tok && s <= now ? C.now : C.mut, t === S.tok ? 2.5 : 1));
      if (on && kind === 'attn') {
        const wts = ex.attnRow(l, ex.hasHeads(S.tok) ? S.head : -1, S.tok), best = [...wts.keys()].filter(t => t !== S.tok && wts[t] > 0).sort((m, n) => wts[n] - wts[m]).slice(0, 14), most = Math.max(wts[best[0]] ?? 0, 5 / T);
        const end = at(S.tok);
        for (const t of best) { const u = wts[t] / most, b = at(t); p.fade(0.25 + 0.75 * Math.min(1, u), () => p.line(...at2([x - 3.2, ...b]), ...at2([x, ...end]), C.attn, 1 + 4 * Math.min(1, u))); }
      }
    }
    if (kind === 'embed' && text) { // token names at the entrance, when there is room
      const gap = Math.abs(at2([x, ...at(1 % T)])[0] - at2([x, ...at(0)])[0]) + Math.abs(at2([x, ...at(1 % T)])[1] - at2([x, ...at(0)])[1]);
      for (let t = 0; t < T; t++) if (gap > 12 || t === S.tok) { const c = at2([x, high, at(t)[1]]); p.text(shown(ex.tokens[t]).trim(), c[0], c[1] - 9, { size: 12, align: 'center', color: t === S.tok ? C.now : C.ink, bold: t === S.tok, max: Math.max(26, gap - 2) }); }
    }
    if (!text && kind === 'embed') { const c = at2([x, ...at(0)]); p.text('[CLS]', c[0], c[1] - 10, { size: 12, align: 'center', color: S.tok ? C.mut : C.now }); }
  }
  labels.forEach(f => f());
  const who = text ? `“${shown(ex.tokens[S.tok]).trim()}”` : S.tok ? 'the selected patch' : '[CLS]';
  $('viewnote').textContent = {
    embed: `Each ${text ? 'token' : 'patch'} has its own lane through the model. The yellow lane belongs to ${who}. Drag to turn, tap a plate to open it.`,
    attn: `Attention plate: lanes may cross here. Teal lines bring information from other lanes to ${who}. Brighter squares get more attention.`,
    mlp: `Neuron plate: lanes do not cross here. Each ${text ? 'token' : 'patch'} is processed alone. Brighter squares mean more neuron activity.`,
    output: `The yellow lane has passed every plate, and its numbers are turned into the answer.${text || !S.tok ? '' : ' For images, the answer is read from [CLS].'}`,
  }[phase];
}

const inside = (q, x, y) => q.reduce((hit, [ax, ay], i) => { const [bx, by] = q[(i + 1) % q.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);

export function bind3d(app) {
  const c = $('solid');
  let start = null;
  c.onpointerdown = e => { start = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: false }; c.setPointerCapture(e.pointerId); };
  c.onpointermove = e => {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 5) start.moved = true;
    if (!start.moved) return;
    view.yaw = Math.max(-1.35, Math.min(-0.12, start.yaw + dx * 0.006));
    view.pitch = Math.max(-0.1, Math.min(1.1, start.pitch + dy * 0.006));
    draw(app);
  };
  c.onpointerup = e => {
    if (start && !start.moved) {
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const hits = view.plates.filter(q => inside(q.q, x, y)); // nearest first
      const hit = hits.find(q => q.s !== app.S.stage) ?? hits[0];
      if (hit) app.jump(hit.s);
    }
    start = null;
  };
  c.onpointercancel = () => { start = null; };
}
