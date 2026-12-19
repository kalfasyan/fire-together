// One layer up close: every operation inside attention and the MLP, with the size of the data at each
// point. The head patterns and the neurons are the real values of the selected layer and token.

import { activationLevel, heat } from './colors.js';
import { layerOf, phaseOf } from './data.js';
import { C, Pen } from './pen.js';
import { $, normalise, shown } from './views.js';

export const BLUEPRINT_WIDTH = 1060;

export function renderBlueprint(app) {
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
  $('blue').onclick = e => { const r = $('blue').getBoundingClientRect(); app.jump(2 * layerOf(app.S.stage, app.ex.dims.L) + ((e.clientX - r.left) / r.width < 606 / BLUEPRINT_WIDTH ? 1 : 2)); };
}
