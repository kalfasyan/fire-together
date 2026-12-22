// One layer up close: every operation inside attention and the MLP, with the size of the data at each
// point. The head patterns and the neurons are the real values of the selected layer and token.

import { activationLevel, heat } from './colors.js';
import { layerOf, phaseOf } from './data.js';
import { C, Pen } from './pen.js';
import { $, normalise, shown } from './views.js';

export const BLUEPRINT_WIDTH = 1060;

// Phones show one half of the layer at a time, as a list of operations from top to bottom.
const tall = () => $('mapbox').clientWidth < 600;
function renderTall(app) {
  const { ex, S } = app, { L, T, D, F, H } = ex.dims, text = ex.kind === 'text', l = layerOf(S.stage, L), attn = phaseOf(S.stage, L) !== 'mlp', color = attn ? C.attn : C.mlp;
  const height = attn ? 520 : 440;
  $('blue').style.height = `${height}px`;
  const p = new Pen($('blue')), x0 = 26, left = 70, w = p.W - left - 4, mid = left + w / 2, n = v => v.toLocaleString();
  const box = (y, title, sub, stroke = C.mut, x = left, bw = w) => { p.box(x, y, bw, 46, { fill: C.cell, stroke }); p.text(title, x + bw / 2, y + (sub ? 16 : 23), { align: 'center', bold: true, max: bw - 8 }); if (sub) p.text(sub, x + bw / 2, y + 33, { align: 'center', size: 12, color: C.mut, max: bw - 8 }); };
  const down = (a, b, x = mid) => p.arrow(x, a, x, b - 1, C.mut, 1.5);
  p.arrow(x0, 0, x0, height - 4, C.now, 5);
  p.text(attn ? `Attention in layer ${l}` : `Neurons (MLP) in layer ${l}`, left, 14, { bold: true, color: attn ? C.attn : '#ff8068' });
  p.arrow(x0 + 4, 55, left - 1, 55, color); box(32, 'Rescale', 'layer norm: a standard size');
  const back = y => { p.line(mid, y - 14, mid, y, color); p.arrow(mid, y, x0 + 14, y, color); p.dot(x0, y, 12, C.bg); p.x.strokeStyle = color; p.x.lineWidth = 2; p.x.beginPath(); p.x.arc(x0, y, 12, 0, 7); p.x.stroke(); p.text('+', x0, y, { align: 'center', size: 17, bold: true, color }); p.text('added to the running total', mid + 8, y + 16, { size: 12, color: C.mut, align: 'center', max: w }); };
  if (attn) {
    const q = (w - 12) / 3;
    [['Query', 'I look for', C.now], ['Key', 'I offer', C.attn], ['Value', 'I share', C.mlp]].forEach(([a, b, k], i) => { const x = left + i * (q + 6); down(78, 96, x + q / 2); box(96, a, b, k, x, q); });
    const cols = H > 6 ? 6 : H, rows = Math.ceil(H / cols), vx = left + w - q / 2, room = w - q / 2 - 14, side = Math.min(room / cols - 4, rows > 1 ? 60 : 76), gw = cols * (side + 4) - 4, hx = left + (room - gw) / 2, hy = 172;
    down(142, hy - 6, left + q / 2); down(142, hy - 6, left + q * 1.5 + 6);
    for (let h = 0; h < H; h++) {
      const x = hx + (h % cols) * (side + 4), y = hy + Math.floor(h / cols) * (side + 4), m = text ? Math.min(T, 24) : ex.grid, c = side / m;
      if (text) for (let a = 0; a < m; a++) { const v = ex.attnRow(l, h, a); for (let j = 0; j <= a; j++) { p.x.fillStyle = `rgb(${heat(Math.sqrt(v[j]))})`; p.x.fillRect(x + j * c, y + a * c, c + 0.3, c + 0.3); } }
      else { const v = normalise(ex.attnRow(l, h, 0), true); for (let j = 1; j < T; j++) { p.x.fillStyle = `rgb(${heat(v[j])})`; p.x.fillRect(x + ((j - 1) % m) * c, y + Math.floor((j - 1) / m) * c, c + 0.3, c + 0.3); } }
      p.box(x, y, side, side, { stroke: h === S.head ? C.now : C.line, lw: h === S.head ? 2 : 1, r: 1 });
    }
    const hb = hy + rows * (side + 4) + 12;
    p.text(`${H} heads: ${text ? 'who looks at whom' : 'where [CLS] looks'}`, left + room / 2, hb, { align: 'center', size: 12, color: C.mut, max: room });
    down(hb + 10, 346, left + room / 2); p.arrow(vx, 142, vx, 345, C.mlp, 1.5);
    box(346, 'Collect', 'values, by their share'); down(392, 410); box(410, 'Join', `all heads: ${H} × ${D / H} = ${D} numbers`); back(476);
  } else {
    down(78, 96); box(96, 'Widen', `${D} → ${n(F)} numbers`); down(142, 164);
    const acts = ex.mlpRow(l, S.tok), cols = F > 2000 ? 96 : 48, rows = Math.ceil(F / cols), c = Math.min(w / cols, 116 / rows), x = mid - (cols * c) / 2;
    for (let i = 0; i < F; i++) { p.x.fillStyle = `rgb(${heat(activationLevel(acts[i]))})`; p.x.fillRect(x + (i % cols) * c, 168 + Math.floor(i / cols) * c, c * 0.88, c * 0.88); }
    const by = 168 + rows * c + 14;
    p.text(`${n(F)} neurons after the bend (GELU)`, mid, by, { align: 'center', size: 12, color: C.mut, max: w }); down(by + 10, 330); box(330, 'Narrow', `${n(F)} → ${D} numbers`); back(396);
  }
  $('viewnote').textContent = `The yellow line is the running total. Data leaves it, is processed, and is added back at +. The coloured tiles are the real values for layer ${l}. Tap the picture for ${attn ? 'the neurons' : 'attention'}.`;
}

export function renderBlueprint(app) {
  if (tall()) return renderTall(app);
  $('blue').style.height = '';
  const { ex, S } = app, { L, T, D, F, H } = ex.dims, text = ex.kind === 'text', l = layerOf(S.stage, L), phase = phaseOf(S.stage, L);
  const p = new Pen($('blue')), k = p.W / BLUEPRINT_WIDTH, line = 290, row = 130, split = 606 * k, n = v => v.toLocaleString();
  const lit = { attn: phase !== 'mlp', mlp: phase !== 'attn' };
  const box = (x, w, title, sub, color, y = row, h = 54) => { p.box(x * k, y - h / 2, w * k, h, { fill: C.cell, stroke: color }); p.text(title, (x + w / 2) * k, sub ? y - 9 : y, { align: 'center', size: 13, bold: true, max: w * k - 6 }); if (sub) p.text(sub, (x + w / 2) * k, y + 11, { align: 'center', size: 12, color: C.mut, max: w * k - 6 }); };
  const go = (a, b, y = row) => p.arrow(a * k, y, b * k - 1, y, C.mut, 1.5);
  const size = (x, y, s) => p.text(s, x * k, y, { align: 'center', size: 12, color: C.now });
  const plus = (x, color) => { p.x.beginPath(); p.x.arc(x * k, line, 11, 0, 7); p.x.fillStyle = C.bg; p.x.fill(); p.x.strokeStyle = color; p.x.lineWidth = 2; p.x.stroke(); p.text('+', x * k, line, { align: 'center', size: 17, bold: true, color }); };

  p.box(22 * k, 12, split - 34 * k, 232, { stroke: phase === 'attn' ? C.now : C.line, lw: phase === 'attn' ? 2.5 : 1, r: 12 });
  p.box(split, 12, p.W - split - 22 * k, 232, { stroke: phase === 'mlp' ? C.now : C.line, lw: phase === 'mlp' ? 2.5 : 1, r: 12 });
  p.arrow(4, line, p.W - 6, line, C.now, 5);

  p.fade(lit.attn ? 1 : 0.65, () => {
    p.text(`Attention in layer ${l}`, 36 * k, 32, { bold: true, color: C.attn });
    p.line(70 * k, line, 70 * k, row + 28, C.attn); p.arrow(70 * k, row + 60, 70 * k, row + 29, C.attn);
    box(36, 68, 'Rescale', 'layer norm', C.mut);
    ['Query', 'Key', 'Value'].forEach((s, i) => { const y = row - 52 + i * 52; p.line(104 * k, row, 136 * k, y, C.mut); box(136, 84, s, ['what I look for', 'what I offer', 'what I share'][i], [C.now, C.attn, C.mlp][i], y, 44); });
    // Real patterns, one tile per head: who looks at whom, or where [CLS] looks in the image.
    const cols = H > 3 ? Math.ceil(Math.sqrt(H)) : H, rows = Math.ceil(H / cols), side = Math.min((150 * k) / cols, 130 / rows) - 4, hx = 272 * k, hy = row - (rows * (side + 4)) / 2;
    p.line(220 * k, row - 52, 264 * k, row - 12, C.mut); p.line(220 * k, row, 264 * k, row, C.mut);
    for (let h = 0; h < H; h++) {
      const x = hx + (h % cols) * (side + 4), y = hy + Math.floor(h / cols) * (side + 4), m = text ? Math.min(T, 24) : ex.grid, c = side / m;
      if (text) for (let q = 0; q < m; q++) { const v = ex.attnRow(l, h, q); for (let j = 0; j <= q; j++) { p.x.fillStyle = `rgb(${heat(Math.sqrt(v[j]))})`; p.x.fillRect(x + j * c, y + q * c, c + 0.3, c + 0.3); } }
      else { const v = normalise(ex.attnRow(l, h, 0), true); for (let j = 1; j < T; j++) { p.x.fillStyle = `rgb(${heat(v[j])})`; p.x.fillRect(x + ((j - 1) % m) * c, y + Math.floor((j - 1) / m) * c, c + 0.3, c + 0.3); } }
      p.box(x, y, side, side, { stroke: h === S.head ? C.now : C.line, lw: h === S.head ? 2 : 1, r: 1 });
    }
    p.text(`${H} heads: ${text ? 'who looks at whom' : 'where [CLS] looks'}`, 347 * k, 226, { align: 'center', size: 12, color: C.mut, max: 190 * k });
    go(430, 446); box(446, 60, 'Collect', 'by share', C.mut); p.line(220 * k, row + 52, 250 * k, row + 78, C.mlp); p.line(250 * k, row + 78, 476 * k, row + 78, C.mlp); p.arrow(476 * k, row + 78, 476 * k, row + 29, C.mlp, 1.5);
    go(506, 520); box(520, 60, 'Join', 'all heads', C.mut);
    p.line(550 * k, row + 27, 550 * k, line - 12, C.attn); size(347, 34, `each head works with ${D / H} numbers`);
  });
  p.fade(lit.mlp ? 1 : 0.65, () => {
    p.text(`Neurons (MLP) in layer ${l}`, split + 14 * k, 32, { bold: true, color: C.mlp });
    p.line(654 * k, line, 654 * k, row + 28, C.mlp); p.arrow(654 * k, row + 60, 654 * k, row + 29, C.mlp);
    box(620, 68, 'Rescale', 'layer norm', C.mut); go(688, 702);
    box(702, 72, 'Widen', `${D} → ${n(F)}`, C.mut); go(774, 790);
    const acts = ex.mlpRow(l, S.tok), cols = F > 2000 ? 64 : 32, rows = Math.ceil(F / cols), c = Math.min((132 * k) / cols, 130 / rows), y = row - (rows * c) / 2, x = 792 * k;
    for (let i = 0; i < F; i++) { p.x.fillStyle = `rgb(${heat(activationLevel(acts[i]))})`; p.x.fillRect(x + (i % cols) * c, y + Math.floor(i / cols) * c, c * 0.9, c * 0.9); }
    p.text(`${n(F)} neurons after the bend (GELU)`, 858 * k, 226, { align: 'center', size: 12, color: C.mut, max: 230 * k });
    go(926, 944); box(944, 72, 'Narrow', `${n(F)} → ${D}`, C.mut);
    p.line(980 * k, row + 27, 980 * k, line - 12, C.mlp);
  });
  plus(550, C.attn); plus(980, C.mlp);
  for (const x of [300, 765]) { p.x.fillStyle = C.bg; p.x.fillRect((x - 100) * k, line + 12, 200 * k, 16); size(x, line + 20, `${T} tokens × ${D} numbers`); }
  $('viewnote').textContent = `The yellow line is the running total. Data leaves it, is processed, and is added back at +. The coloured tiles are the real values for layer ${l}${text ? ` and “${shown(ex.tokens[S.tok]).trim()}”` : ''}. Tap a half to open it.`;
}

export function bindBlueprint(app) {
  $('blue').onclick = e => { const r = $('blue').getBoundingClientRect(), { L } = app.ex.dims, first = 2 * layerOf(app.S.stage, L) + 1;
    if (tall()) return app.jump(phaseOf(app.S.stage, L) === 'mlp' ? first : first + 1);
    app.jump(first - 1 + ((e.clientX - r.left) / r.width < 606 / BLUEPRINT_WIDTH ? 1 : 2)); };
}
