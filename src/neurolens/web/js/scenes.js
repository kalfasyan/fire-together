// The animated pictures of the lesson. Each scene draws one step at progress t (0..1) and depends only
// on its arguments, so replaying or resizing always gives the same picture.
// Every value drawn comes from the example being shown; schematic parts are labelled on screen.

import { activationLevel, heat } from './colors.js';
import { C, bend, css, lerp, part, spread } from './pen.js';

const pct = v => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
const num = v => (v < -0.004 ? `−${Math.abs(v).toFixed(2)}` : v.toFixed(2));

// ------------------------------------------------------------------ shared: a + b = c on vectors
function sum(p, t, rows) {
  const x = 34, w = p.W - x - 12, h = p.narrow ? 30 : 36, ref = spread(rows[2].v, Math.floor(w / 11));
  const at = [part(t, 0, 0.2), part(t, 0.2, 0.45), part(t, 0.5, 0.85)];
  rows.forEach((r, i) => p.fade(i === 2 ? part(t, 0.45, 0.55) : at[i], () => {
    const y = 48 + i * 100;
    p.text(r.name, x, y - 16, { bold: true, color: r.color, max: w });
    if (i) p.text(i === 1 ? '+' : '=', 14, y + h / 2, { size: 24, bold: true, align: 'center' });
    p.strip(r.v, x, y, w, h, { ref, upto: i === 2 ? at[2] : 1 });
  }));
  // One column worked out in digits (a column whose rounded digits add up exactly).
  const n = Math.min(rows[0].v.length, Math.floor(w / 11)), two = v => Math.round(v * 100);
  let k = -1;
  for (let i = 0; i < n; i++) if (two(rows[0].v[i]) + two(rows[1].v[i]) === two(rows[2].v[i]) && (k < 0 || Math.abs(rows[1].v[i]) > Math.abs(rows[1].v[k]))) k = i;
  if (k >= 0) p.fade(part(t, 0.85, 1), () => {
    const cw = w / n;
    for (let i = 0; i < 3; i++) p.box(x + k * cw - 2, 46 + i * 100, cw + 3, h + 4, { stroke: C.now, lw: 2, r: 3 });
    p.text(`Outlined column: ${num(rows[0].v[k])} + ${num(rows[1].v[k])} = ${num(rows[2].v[k])}`, p.W / 2, 316, { align: 'center', color: C.now });
  });
  p.text(`Showing the first ${n} of ${rows[0].v.length} numbers · cyan negative, red positive`, p.W / 2, 343, { max: p.W - 16, size: p.narrow ? 11 : 12, color: C.mut, align: 'center' });
}

// ------------------------------------------------------------------ the question
const TEXT_LIMIT = 28; // words of a long input that fit the picture
const sentence = (p, c, t) => {
  const size = p.narrow ? 24 : 32, room = p.W - 48, lines = [''];
  for (const w of c.ex.tokens.slice(-TEXT_LIMIT).join('').split(/(\n)|(?<= )/).filter(Boolean)) {
    if (w === '\n') lines.push('');
    else if (lines.at(-1) && p.width(lines.at(-1) + w, size, true) > room) lines.push(w);
    else lines[lines.length - 1] += w;
  }
  if (p.width(lines.at(-1), size, true) + 80 > room) lines.push('');
  const lh = size * 1.45, y = p.H / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((s, i) => p.text(s, 24, y + i * lh, { size, bold: true }));
  const x = 24 + p.width(lines.at(-1), size, true) + 8;
  p.fade(0.35 + 0.65 * part(t, 0, 0.4), () => { p.box(x, y + (lines.length - 1) * lh - size * 0.62, 64, size * 1.24, { stroke: C.now, dash: [5, 4] }); p.text('?', x + 32, y + (lines.length - 1) * lh, { size, bold: true, color: C.now, align: 'center' }); });
};
const picture = (p, c) => {
  const S = Math.min(p.W - 32, p.H - 32);
  p.x.drawImage(c.img, (p.W - S) / 2, (p.H - S) / 2, S, S);
};
const chances = (p, c, t) => {
  const rest = 1 - c.finals.slice(0, 4).reduce((a, f) => a + f[1], 0), rows = [...c.finals.slice(0, 4), [`${(c.ex.dims.V - 4).toLocaleString()} others`, rest]];
  const lx = p.narrow ? 124 : 210, bw = p.W - lx - 66, most = Math.max(...rows.map(r => r[1]));
  rows.forEach(([word, v], i) => {
    const y = 54 + i * 62, u = part(t, i * 0.1, i * 0.1 + 0.4), you = c.guessed && c.esc(word) === c.guessed, other = i === 4;
    p.text(word, 14, y, { bold: !i, color: i ? (other ? C.mut : C.ink) : C.now, max: lx - 24 });
    if (you) p.text('your pick', 14, y + 20, { size: 12, color: C.attn });
    p.box(lx, y - 13, Math.max(2, (bw * v * u) / most), 26, other ? { stroke: C.mut, r: 4, dash: [4, 3] } : { fill: i ? C.fire : C.now, r: 4 });
    p.text(pct(v * u), lx + (bw * v * u) / most + 8, y, { bold: !i });
  });
};
// Where the clue is and where it is needed. Before the lesson the wires are a question; after it,
// they carry the real weights of the strongest link.
const clue = done => (p, c, t) => {
  const last = c.tok, room = Math.max(2, Math.min(last + 1, Math.floor((p.W - 16) / (p.narrow ? 62 : 78))));
  const marked = c.clue.length ? c.clue : done && c.link ? [c.link.k] : [], order = [last, ...marked, ...[...Array(last).keys()].reverse()];
  const show = [...new Set(order)].slice(0, room).sort((a, b) => a - b), slot = (p.W - 16) / show.length, w = Math.min(slot - 6, 100), y = 236;
  const at = k => 8 + slot * (show.indexOf(k) + 0.5), weights = done && c.link ? c.ex.attnRow(c.link.l, c.link.h, last) : null, from = show.filter(k => k !== last && (marked.length ? marked.includes(k) : true));
  for (const k of from) {
    const a = [at(k), y - 20], b = [at(last), y - 20], lift = Math.min(60 + Math.abs(a[0] - b[0]) * 0.42, 300), v = weights ? weights[k] : 0;
    const path = to => { p.x.beginPath(); for (let i = 0; i <= 30; i++) p.x.lineTo(...bend(a, b, lift, (to * i) / 30)); p.x.stroke(); };
    p.x.strokeStyle = C.attn; p.x.lineWidth = done ? 1.5 + 14 * v : 1.5;
    if (!done) p.x.setLineDash([4, 6]);
    path(part(t, 0.15, 0.7)); p.x.setLineDash([]);
    if (done) for (let i = 0, n = Math.max(1, Math.round(v * 20)); i < n; i++) { const f = t * 1.6 - (0.6 * i) / n; if (f > 0 && f < 1) p.dot(...bend(a, b, lift, f), 3.5, C.now); }
  }
  for (const k of show) {
    const mark = marked.includes(k);
    p.fade(mark || k === last || !marked.length ? 1 : 0.5, () => p.chip(c.tokens[k], at(k), y, w, { on: k === last, color: mark ? C.attn : C.line }));
    if (weights && mark) p.fade(part(t, 0.4, 0.8), () => p.text(pct(weights[k]), at(k), y + 31, { align: 'center', bold: true }));
  }
  if (!done && marked.length) p.text('the clue', marked.filter(k => show.includes(k)).reduce((a, k, _, all) => a + at(k) / all.length, 0), y + 32, { align: 'center', color: C.attn, bold: true });
  if (!done) p.fade(part(t, 0.6, 1), () => { const low = marked.includes(last - 1) && slot < 90 ? 24 : 0; p.text('the answer', p.W - 10, y + 32 + low, { align: 'right', color: C.now, bold: true }); p.text('is read here', p.W - 10, y + 50 + low, { align: 'right', color: C.now, size: 13 }); p.text('How does it get there?', p.W / 2, 28, { align: 'center', bold: true, size: 17 }); });
  else p.fade(part(t, 0.65, 1), () => { const aw = Math.min(130, p.width(c.finals[0][0], 14, true) + 26), ax = Math.min(at(last), p.W - aw / 2 - 8); p.arrow(at(last), y + 20, at(last), y + 50, C.now); p.chip(c.finals[0][0], ax, y + 72, aw, { on: true, h: 38 }); });
  const hidden = last + 1 - show.length;
  if (hidden > 0) p.text(`${hidden} token${hidden > 1 ? 's' : ''} not drawn`, 12, p.H - 14, { size: 12, color: C.mut });
};
const emptySpot = (p, c, t) => {
  const S = p.narrow ? 200 : 270, x0 = 14, y0 = (p.H - S) / 2, q = S / c.g, cls = [p.W - (p.narrow ? 62 : 120), p.H / 2];
  p.x.drawImage(c.img, x0, y0, S, S);
  p.x.strokeStyle = C.attn; p.x.lineWidth = 1.5; p.x.setLineDash([4, 6]);
  for (const [r, col] of [[3, 4], [5, 9], [7, 6], [10, 10], [11, 3]]) { const a = [x0 + (col + 0.5) * q, y0 + (r + 0.5) * q], u = part(t, 0.1, 0.7); p.x.beginPath(); for (let i = 0; i <= 24; i++) p.x.lineTo(...bend(a, [cls[0] - 40, cls[1]], 16, (u * i) / 24)); p.x.stroke(); }
  p.x.setLineDash([]);
  p.chip('[CLS]', ...cls, 76, { on: true, h: 40 });
  p.text('no image yet', cls[0], cls[1] + 36, { align: 'center', color: C.mut });
  p.fade(part(t, 0.6, 1), () => p.text('How does the image get there?', p.W / 2, 22, { align: 'center', bold: true, size: 17, max: p.W - 16 }));
};
// The route: four small pictures, with the two middle ones repeated in every layer.
const route = done => (p, c, t) => {
  const xs = [0.125, 0.375, 0.625, 0.875].map(f => p.W * f), y = 172, s = p.narrow ? 52 : 80, u = done ? 1 : t;
  const names = ['Numbers', 'Attention', 'Neurons', 'Answer'], subs = p.narrow ? ['', 'share', 'think', ''] : [c.text ? 'text goes in' : 'an image goes in', 'share', 'think alone', 'read once'];
  p.line(xs[0], y, xs[3], y, C.line, 5);
  if (!done) p.line(xs[0], y, lerp(xs[0], xs[3], part(t, 0, 0.9)), y, C.now, 5);
  p.fade(part(u, 0.55, 0.8), () => { // the loop
    const a = xs[1], b = xs[2], top = y - s / 2 - 34;
    p.line(b, y - s / 2 - 6, b, top, C.mut); p.line(b, top, a, top, C.mut); p.arrow(a, top, a, y - s / 2 - 8, C.mut);
    p.text(`× ${c.ex.dims.L} layers`, (a + b) / 2, top - 16, { align: 'center', bold: true });
  });
  xs.forEach((x, i) => p.fade(part(u, i * 0.2, i * 0.2 + 0.25), () => {
    const l = x - s / 2, q = s / 5;
    p.box(l - 6, y - s / 2 - 6, s + 12, s + 12, { fill: C.panel, stroke: [C.mut, C.attn, C.mlp, C.now][i], lw: 2, r: 10 });
    if (i === 0) p.strip(c.input, l, y - s / 6, s, s / 3);
    if (i === 1) { const d = [0.12, 0.5, 0.88].map(f => l + s * f), by = y + s * 0.28; p.x.strokeStyle = C.attn; [[0, 4], [1, 1.5]].forEach(([k, w]) => { p.x.lineWidth = w; p.x.beginPath(); for (let j = 0; j <= 16; j++) p.x.lineTo(...bend([d[k], by], [d[2], by], s * (k ? 0.5 : 1), j / 16)); p.x.stroke(); }); d.forEach((X, k) => p.dot(X, by, s * 0.08, k === 2 ? C.now : C.ink)); }
    if (i === 2) for (let k = 0; k < 25; k++) { p.x.fillStyle = [6, 13, 21].includes(k) ? C.mlp : C.cell; p.x.fillRect(l + (k % 5) * q + 1, y - s / 2 + Math.floor(k / 5) * q + 1, q - 2, q - 2); }
    if (i === 3) [0.95, 0.5, 0.25].forEach((f, k) => p.box(l, y - s * 0.38 + k * s * 0.28, s * f, s * 0.18, { fill: k ? C.fire : C.now, r: 2 }));
    p.text(names[i], x, y + s / 2 + 26, { align: 'center', bold: true, size: p.narrow ? 13 : 15 });
    p.text(subs[i], x, y + s / 2 + 46, { align: 'center', size: 13, color: C.mut });
    if (done) p.fade(part(t, i * 0.2, i * 0.2 + 0.2), () => { const ty = y + s / 2 + 74; p.dot(x, ty, 12, C.now); p.x.strokeStyle = C.bg; p.x.lineWidth = 2.5; p.x.beginPath(); p.x.moveTo(x - 5, ty); p.x.lineTo(x - 1, ty + 4); p.x.lineTo(x + 6, ty - 5); p.x.stroke(); });
  }));
};
// The conclusion's big idea: the real size of everything added to the running total.
const additions = (p, c, t) => {
  const { L } = c.ex.dims, adds = [...Array(2 * L).keys()].map(i => (i % 2 ? c.ex.norms.mlp_out : c.ex.norms.attn_out)[i >> 1][c.tok]), most = Math.max(...adds, 1e-6);
  const y = 262, x0 = 20, w = p.W - 40, bw = w / (2 * L), at = i => x0 + (i + 0.5) * bw, u = part(t, 0, 0.9);
  p.text('attention', 32, 24, { color: C.ink }); p.dot(20, 24, 6, C.attn); p.text('neurons', 128, 24, { color: C.ink }); p.dot(116, 24, 6, C.mlp);
  adds.forEach((v, i) => p.fade(part(t, (0.8 * i) / adds.length, (0.8 * i) / adds.length + 0.12), () => {
    const h = Math.max(3, (190 * v) / most);
    p.box(at(i) - bw * 0.38, y - 8 - h, bw * 0.76, h, { fill: i % 2 ? C.mlp : C.attn, r: 2 });
  }));
  p.line(x0 - 8, y, x0 + w + 8, y, C.line, 6); p.line(x0 - 8, y, lerp(x0 - 8, x0 + w + 8, u), y, C.now, 6);
  for (let l = 0; l < L; l++) if (L <= 6 || l % (p.narrow ? 3 : 2) === 0 || l === L - 1) p.text(`${p.narrow ? 'L' : 'Layer '}${l}`, at(2 * l) + bw / 2, y + 22, { align: 'center', size: 12, color: C.mut });
  p.text('the running total', p.W / 2, y + 48, { align: 'center', color: C.now, bold: true });
  p.text('Bar height: size (length) of what each step adds', p.W / 2, p.H - 14, { align: 'center', size: 12, color: C.mut, max: p.W - 10 });
};
const looked = (p, c, t) => {
  const S = Math.min(p.narrow ? 190 : 280, p.H - 60), x0 = 14, y0 = (p.H - S) / 2, q = S / c.g, most = Math.max(...c.weights.slice(1), 1e-6), tx = x0 + S + (p.narrow ? 14 : 50);
  p.x.drawImage(c.img, x0, y0, S, S);
  p.fade(0.55 * part(t, 0, 0.3), () => { p.x.fillStyle = C.bg; p.x.fillRect(x0, y0, S, S); });
  for (let k = 1; k < c.weights.length; k++) { const v = c.weights[k] / most; p.fade(v * 0.85 * part(t, 0.1, 0.6), () => { p.x.fillStyle = `rgb(${heat(0.35 + v * 0.4)})`; p.x.fillRect(x0 + ((k - 1) % c.g) * q, y0 + Math.floor((k - 1) / c.g) * q, q, q); }); }
  p.fade(part(t, 0.5, 0.9), () => { p.text('[CLS] says', tx, p.H / 2 - 34, { color: C.mut }); p.text(c.finals[0][0], tx, p.H / 2, { size: p.narrow ? 19 : 28, bold: true, color: C.now, max: p.W - tx - 6 }); p.text(pct(c.finals[0][1]), tx, p.H / 2 + 32); });
};

// ------------------------------------------------------------------ 1. text becomes numbers
// Lay tokens out in centred rows; drops the earliest ones if they don't fit.
function layout(p, c, gap, rowH, limit) {
  for (let first = 0; ; first++) {
    const rows = [[]];
    let x = 0;
    for (let i = first; i < c.ex.dims.T; i++) {
      const w = Math.max(30, p.width(c.tokens[i], 14, true) + 18);
      if (x + w > p.W - 24) { rows.push([]); x = 0; }
      rows.at(-1).push({ i, w, x }); x += w + gap;
    }
    if (rows.length * rowH > limit && first < c.ex.dims.T - 1) continue;
    const out = [];
    rows.forEach((r, j) => { const full = r.at(-1).x + r.at(-1).w; r.forEach(q => out.push({ ...q, x: (p.W - full) / 2 + q.x + q.w / 2, y: j * rowH })); });
    return { chips: out, height: rows.length * rowH, first };
  }
}
const cut = first => (first ? ` · first ${first} tokens not drawn` : '');

const textTokens = (p, c, t) => {
  const g = part(t, 0.2, 0.7), { chips, height, first } = layout(p, c, 8, 50, 250), top = (p.H - height) / 2 + 20;
  for (const q of chips) {
    p.fade(g, () => p.chip('', q.x, top + q.y, q.w));
    p.text(c.tokens[q.i], lerp(p.W / 2 + (q.x - p.W / 2) * 0.86, q.x, g), top + q.y, { align: 'center' });
  }
  p.fade(part(t, 0.7, 1), () => p.text(`${c.ex.dims.T} tokens${cut(first)}`, p.W / 2, p.H - 24, { align: 'center', color: C.mut }));
};
const textIds = (p, c, t) => {
  const { chips, height, first } = layout(p, c, 14, 84, 290), top = (p.H - height) / 2 + 18;
  chips.forEach((q, n) => {
    p.chip(c.tokens[q.i], q.x, top + q.y, q.w, { on: q.i === c.tok });
    p.fade(part(t, (0.6 * n) / chips.length, (0.6 * n) / chips.length + 0.35), () => {
      p.arrow(q.x, top + q.y + 19, q.x, top + q.y + 34, C.mut, 1.5);
      p.text(c.ex.ids[q.i], q.x, top + q.y + 45, { align: 'center', size: 13, color: q.i === c.tok ? C.now : C.ink });
    });
  });
  p.text(`Token number in the model's vocabulary${cut(first)}`, p.W / 2, p.H - 14, { align: 'center', size: 12, color: C.mut });
};
const textLookup = (p, c, t) => {
  const id = c.ex.ids[c.tok], tx = p.narrow ? 130 : p.W * 0.36, tw = p.W - tx - 14, pull = part(t, 0.5, 0.95), mid = 5;
  p.chip(c.tokens[c.tok], 56, 120, 86, { on: true });
  p.text(`number ${id}`, 56, 152, { align: 'center', size: 13, color: C.now });
  p.text(`Table: ${c.ex.dims.V.toLocaleString()} rows`, tx, 18, { bold: true, max: tw });
  for (let r = 0; r < 11; r++) p.box(tx, 34 + r * 16, tw, 12, { fill: C.cell, r: 2 });
  p.fade(part(t, 0.1, 0.4), () => {
    p.arrow(104, 120, tx - 8, 120, C.now);
    p.strip(c.content, tx, 34 + mid * 16, tw, 12, { ref: spread(c.content) });
    p.box(tx - 2, 32 + mid * 16, tw + 4, 16, { stroke: C.now, r: 3 });
  });
  p.fade(pull, () => {
    const x = lerp(tx, 14, pull), y = lerp(34 + mid * 16, 260, pull);
    p.strip(c.content, x, y, p.W - 14 - x, lerp(12, 40, pull), { ref: spread(c.content) });
    p.text(`“${c.tokens[c.tok]}” as ${c.content.length} numbers`, 14, 242, { bold: true });
  });
  p.text('Grey rows are a sketch; the coloured row is real', p.W / 2, 330, { size: 12, color: C.mut, align: 'center' });
};
const position = (p, c, t) => sum(p, t, [
  { name: c.text ? `What it is: “${c.tokens[c.tok]}”` : 'What it looks like: the filter scores', v: c.content, color: C.ink },
  { name: c.text ? `Where it is: position ${c.tok + 1}` : `Where it is: row ${c.row + 1}, column ${c.col + 1}`, v: c.position, color: C.now },
  { name: c.text ? 'The token, ready for layer 0' : 'The patch, ready for layer 0', v: c.input, color: C.ink },
]);

// ------------------------------------------------------------------ 1. an image becomes numbers
const tile = (p, c, i, x, y, s) => { // patch i of the input image, with its true pixels
  const { g } = c, q = c.img.naturalWidth / g, n = i - 1;
  p.x.imageSmoothingEnabled = false;
  p.x.drawImage(c.img, (n % g) * q, Math.floor(n / g) * q, q, q, x, y, s, s);
};
const cutUp = (p, c, t) => {
  const g = c.g, gap = 4 * part(t, 0.15, 0.7), S = p.H - 52 - 4 * (g - 1), s = S / g, full = S + gap * (g - 1), x0 = (p.W - full) / 2, y0 = (p.H - 34 - full) / 2;
  for (let i = 1; i <= g * g; i++) tile(p, c, i, x0 + ((i - 1) % g) * (s + gap), y0 + Math.floor((i - 1) / g) * (s + gap), s + (gap ? 0 : 0.5));
  p.fade(part(t, 0.7, 1), () => {
    p.box(x0 + c.col * (s + gap) - 3, y0 + c.row * (s + gap) - 3, s + 6, s + 6, { stroke: C.now, lw: 4, r: 3 });
    p.text(`${g} × ${g} = ${g * g} patches. We follow the yellow one.`, p.W / 2, p.H - 14, { align: 'center', color: C.now });
  });
};
const zoom = (p, c, t) => {
  const S = Math.min(p.W * 0.4, 260), y0 = (p.H - S) / 2, q = S / c.g, Z = S, zx = p.W - Z - 12, u = part(t, 0, 0.6);
  p.x.drawImage(c.img, 12, y0, S, S);
  const fx = 12 + c.col * q, fy = y0 + c.row * q, x = lerp(fx, zx, u), y = lerp(fy, y0, u), s = lerp(q, Z, u);
  p.line(fx, fy, x, y, C.now); p.line(fx, fy + q, x, y + s, C.now);
  p.box(fx, fy, q, q, { stroke: C.now, r: 1 });
  tile(p, c, c.patch, x, y, s);
  p.box(x, y, s, s, { stroke: C.now, lw: 2, r: 1 });
  p.fade(part(t, 0.6, 1), () => {
    p.x.globalAlpha *= 0.35;
    for (let i = 1; i < c.P; i++) { p.line(zx + (i * Z) / c.P, y0, zx + (i * Z) / c.P, y0 + Z, C.bg, 1); p.line(zx, y0 + (i * Z) / c.P, zx + Z, y0 + (i * Z) / c.P, C.bg, 1); }
  });
  p.text(`${c.P} pixels wide, ${c.P} high`, zx + Z / 2, y0 + Z + 18, { align: 'center', max: Z + 20 });
};
const RGB = [[255, 70, 60], [70, 220, 110], [80, 140, 255]], NAMES = ['Red', 'Green', 'Blue'];
const shade = (c, ch, i) => css(RGB[ch].map(v => (v * c.pixels[i * 4 + ch]) / 255));
const channels = p => { const G = Math.min((p.W - 56) / 3, 190), gap = (p.W - 3 * G) / 4; return { G, x: ch => gap + ch * (G + gap), y: 60 }; };
const colours = (p, c, t) => {
  const { G, x, y } = channels(p), u = part(t, 0.1, 0.6), q = G / c.P, k = (c.P / 2) * c.P + c.P / 2;
  for (let ch = 0; ch < 3; ch++) {
    const gx = lerp(x(1), x(ch), u);
    p.x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < c.P ** 2; i++) { p.x.fillStyle = shade(c, ch, i); p.x.fillRect(gx + (i % c.P) * q, y + Math.floor(i / c.P) * q, q, q); }
    p.x.globalCompositeOperation = 'source-over';
    p.fade(part(t, 0.6, 0.8), () => {
      p.text(NAMES[ch], gx + G / 2, y - 18, { align: 'center', bold: true, color: css(RGB[ch]) });
      p.box(gx + (c.P / 2) * q - 1, y + (c.P / 2) * q - 1, q + 2, q + 2, { stroke: '#fff', lw: 2, r: 1 });
      p.text(c.pixels[k * 4 + ch], gx + G / 2, y + G + 24, { align: 'center', size: 22, bold: true });
    });
  }
  p.fade(part(t, 0.8, 1), () => p.text('The boxed pixel as three brightness values, 0 to 255', p.W / 2, p.H - 18, { align: 'center', color: C.mut, size: 13 }));
};
const unroll = (p, c, t) => {
  const { G, x, y } = channels(p), q = G / c.P; // the grids stay faintly visible as a reminder
  p.fade(0.18, () => { for (let ch = 0; ch < 3; ch++) for (let i = 0; i < c.P ** 2; i++) { p.x.fillStyle = shade(c, ch, i); p.x.fillRect(x(ch) + (i % c.P) * q, y + Math.floor(i / c.P) * q, q, q); } });
  const sy = y + G + 36, w = (p.W - 24) / (3 * c.P);
  for (let ch = 0; ch < 3; ch++) for (let r = 0; r < c.P; r++) {
    const n = ch * c.P + r, u = part(t, (0.6 * n) / (3 * c.P), (0.6 * n) / (3 * c.P) + 0.3);
    const rx = lerp(x(ch), 12 + n * w, u), ry = lerp(y + r * q, sy, u), rw = lerp(G, w, u) / c.P, rh = lerp(q, 40, u);
    for (let k = 0; k < c.P; k++) { p.x.fillStyle = shade(c, ch, r * c.P + k); p.x.fillRect(rx + k * rw, ry, rw + 0.3, rh); }
  }
  p.fade(part(t, 0.85, 1), () => p.text(`${c.P} × ${c.P} × 3 colours = ${3 * c.P ** 2} numbers in one row`, p.W / 2, sy + 62, { align: 'center', bold: true, max: p.W - 10 }));
};
const filterScores = (p, c, t) => {
  const n = p.narrow ? 3 : 5, cw = p.W / n, s = p.narrow ? 72 : 78, cx = p.W / 2;
  tile(p, c, c.patch, cx - 28, 26, 56);
  p.box(cx - 28, 26, 56, 56, { stroke: C.now, r: 1 });
  p.text('Our patch', cx, 12, { align: 'center', size: 13, color: C.now });
  c.bestFilters.slice(0, n).forEach((f, i) => p.fade(part(t, i * 0.1, i * 0.1 + 0.25), () => {
    const x = cw * (i + 0.5);
    p.line(cx, 84, x, 118, C.line);
    p.x.imageSmoothingEnabled = false;
    p.x.drawImage(f.picture, x - s / 2, 120, s, s);
    p.text(`filter ${f.i}`, x, 120 + s + 13, { align: 'center', size: 12, color: C.mut });
    p.text(num(f.score), x, 120 + s + 34, { align: 'center', size: 18, bold: true, color: f.score < 0 ? C.attn : C.mlp });
  }));
  p.fade(part(t, 0.6, 0.8), () => {
    p.text(`All ${c.content.length} scores: this row is the patch now`, 12, 270, { bold: true, max: p.W - 24 });
    const k = p.strip(c.content, 12, 286, p.W - 24, 34, { upto: part(t, 0.65, 1) });
    p.text(`first ${k} shown`, p.W / 2, 340, { align: 'center', size: 12, color: C.mut });
  });
};

// ------------------------------------------------------------------ 2. attention
// Step 0: alone. 1: ask. 2: percentages. 3: information moves.
// The slider multiplies the scores before softmax: 0 is an even split, 1 is the real model.
const sharpen = (c, by) => {
  const top = c.matches[0].score, e = c.matches.map(m => Math.exp(by * (m.score - top))), sum = e.reduce((a, b) => a + b, 0), w = new Float32Array(c.weights.length);
  c.matches.forEach((m, i) => { w[m.k] = e[i] / sum; });
  return w;
};
const attendText = step => (p, c, t) => {
  if (step === 2 && (c.knob ?? 1) !== 1) c = { ...c, weights: sharpen(c, c.knob) };
  const { T } = c.ex.dims, room = Math.floor((p.W - 16) / 58), seen = [...Array(c.tok + 1).keys()];
  let show = [...Array(T).keys()];
  if (T > room) show = seen.sort((a, b) => (b === c.tok) - (a === c.tok) || c.weights[b] - c.weights[a]).slice(0, room).sort((a, b) => a - b);
  const slot = (p.W - 16) / show.length, y = 258, at = k => 8 + slot * (show.indexOf(k) + 0.5), w = Math.min(slot - 6, 92);
  for (const k of show) {
    if (k > c.tok || step === 0) continue;
    const a = [at(k), y - 20], b = [at(c.tok), y - 20], lift = 60 + Math.abs(a[0] - b[0]) * 0.42, v = c.weights[k], far = Math.min(lift, 390);
    const path = (from, to) => { p.x.beginPath(); for (let i = 0; i <= 30; i++) p.x.lineTo(...bend(a, b, far, lerp(from, to, i / 30))); p.x.stroke(); };
    if (k === c.tok) continue;
    p.x.strokeStyle = C.attn;
    if (step === 1) { p.x.lineWidth = 1.5; p.x.setLineDash([4, 5]); path(1, 1 - part(t, 0.1, 0.8)); p.x.setLineDash([]); }
    else { const u = step === 2 ? part(t, 0, 0.7) : 1; p.x.lineWidth = lerp(1.5, 1 + 15 * v, u); p.fade(lerp(0.3, 0.2 + 0.8 * Math.sqrt(v), u), () => path(0, 1)); }
    if (step === 3) for (let i = 0, n = Math.max(1, Math.round(v * 26)); i < n; i++) {
      const f = (t * 1.6 - (0.6 * i) / n);
      if (f > 0 && f < 1) p.dot(...bend(a, b, far, f), 3.5, C.now);
    }
  }
  for (const k of show) {
    const hidden = k > c.tok;
    p.fade(hidden ? 0.4 : 1, () => p.chip(c.tokens[k], at(k), y, w, { on: k === c.tok, dim: hidden, color: step > 1 && !hidden ? C.attn : C.line }));
    if (hidden && step) p.text('hidden', at(k), y + 30, { align: 'center', size: 12, color: C.mut });
    if (!hidden && step >= 2) p.fade(step === 2 ? part(t, 0.4, 0.9) : 1, () => p.text(pct(c.weights[k]), at(k), y + 31, { align: 'center', size: 14, bold: c.weights[k] > 0.15, color: c.weights[k] > 0.15 ? C.ink : C.mut }));
  }
  if (step === 3 && t > 0.6) p.fade(part(t, 0.6, 1), () => p.box(at(c.tok) - w / 2 - 5, y - 22, w + 10, 44, { stroke: C.now, lw: 3, r: 10 }));
  const note = step < 2 ? '' : `${c.headName}${show.length < c.tok + 1 ? ` · strongest ${show.length} tokens drawn` : ''}`;
  p.text(note, p.W / 2, p.H - 14, { align: 'center', size: 12, color: C.mut });
};
// One token becomes a query, a key and a value: real numbers for text, a sketch for images.
const threeRoles = (p, c, t) => {
  const rows = [['Query', 'what I am looking for', C.now, 'q'], ['Key', 'what I can be found by', C.attn, 'k'], ['Value', 'what I hand over', C.mlp, 'v']];
  const x = p.narrow ? 108 : 250, w = p.W - x - 14, cy = 172;
  p.chip(c.text ? c.tokens[c.tok] : c.tok ? 'patch' : '[CLS]', p.narrow ? 44 : 96, cy, p.narrow ? 74 : 110, { on: true, h: 40 });
  p.text(`${c.ex.dims.D} numbers`, p.narrow ? 44 : 96, cy + 34, { size: 12, color: C.mut, align: 'center' });
  rows.forEach(([name, what, color, id], i) => p.fade(part(t, i * 0.25, i * 0.25 + 0.3), () => {
    const y = 60 + i * 100;
    p.arrow(p.narrow ? 82 : 154, cy, x - 8, y + 14, color, 2);
    p.text(name, x, y - 28, { bold: true, color, size: 16 });
    p.text(what, x, y - 9, { size: 13, color: C.mut, max: w });
    if (c.roles) p.strip(c.roles[id], x, y + 4, w, 24); else for (let k = 0, n = Math.floor(w / 11); k < n; k++) p.box(x + (k * w) / n, y + 4, w / n - 1, 24, { fill: C.cell, stroke: color, lw: 0.6, r: 1 });
  }));
  p.text(c.roles ? `Real numbers of head ${c.oneHead} · showing ${Math.min(c.roles.q.length, Math.floor(w / 11))} of ${c.roles.q.length} in each list` : 'Sketch: the empty cells stand for learned lists of numbers', p.W / 2, p.H - 12, { size: 12, color: C.mut, align: 'center', max: p.W - 10 });
};
// The selected token's query against the keys of the best matching tokens, with the real scores.
const queryMeetsKeys = (p, c, t) => {
  const lx = p.narrow ? 78 : 120, sx = p.W - (p.narrow ? 108 : 170), w = sx - lx - 14, shown = c.matches.slice(0, 4);
  p.text(`Query of “${c.tokens[c.tok]}”`, lx, 16, { bold: true, color: C.now, max: w + 60 });
  p.strip(c.roles.q, lx, 28, w, 26);
  p.text('score', sx + (p.narrow ? 22 : 34), 78, { size: 12, color: C.mut, align: 'center' }); p.text('share', p.W - (p.narrow ? 28 : 46), 78, { size: 12, color: C.mut, align: 'center' });
  p.text('Keys of the best matches', lx, 78, { size: 13, bold: true, color: C.attn, max: w });
  shown.forEach((m, i) => p.fade(part(t, 0.12 * i, 0.12 * i + 0.3), () => {
    const y = 92 + i * 56;
    p.chip(c.tokens[m.k], lx / 2, y + 16, lx - 16, { on: m.k === c.tok, color: C.attn });
    p.strip(m.key, lx, y + 4, w, 24);
    p.fade(part(t, 0.4 + 0.1 * i, 0.6 + 0.1 * i), () => {
      p.text(m.score < 0 ? `−${Math.abs(m.score).toFixed(1)}` : m.score.toFixed(1), sx + (p.narrow ? 22 : 34), y + 16, { align: 'center', bold: true });
      p.text(pct(m.share), p.W - (p.narrow ? 28 : 46), y + 16, { align: 'center', bold: true, color: C.now });
    });
  }));
  p.text(p.narrow ? `Head ${c.oneHead} · first ${Math.min(c.roles.q.length, Math.floor(w / 11))} of ${c.roles.q.length} numbers shown, all used` : `Head ${c.oneHead} · score = multiply each pair, add up, divide by √${c.roles.q.length} · first ${Math.min(c.roles.q.length, Math.floor(w / 11))} of ${c.roles.q.length} numbers shown, all used`, p.W / 2, p.H - 14, { size: 12, color: C.mut, align: 'center', max: p.W - 10 });
};
const attendImage = step => (p, c, t) => {
  if (step === 2 && c.knob !== undefined && c.knob !== c.l) c = { ...c, l: c.knob, weights: c.ex.attnRow(c.knob, c.head, c.tok) };
  const S = p.narrow ? 212 : 290, x0 = 12, y0 = p.narrow ? 10 : (p.H - S - 24) / 2, q = S / c.g, cls = [x0 + S + (p.narrow ? 48 : 70), y0 + S / 2];
  const at = k => (k ? [x0 + (((k - 1) % c.g) + 0.5) * q, y0 + (Math.floor((k - 1) / c.g) + 0.5) * q] : cls), me = at(c.tok);
  const top = [...c.weights.keys()].filter(k => k && k !== c.tok).sort((a, b) => c.weights[b] - c.weights[a]).slice(0, 14);
  const most = Math.max(c.weights[top[0]], 5 / c.weights.length); // near-even attention must look faint, not strong
  p.x.drawImage(c.img, x0, y0, S, S);
  p.fade(step ? 0.45 : 0.2, () => { p.x.fillStyle = C.bg; p.x.fillRect(x0, y0, S, S); });
  if (step >= 2) for (let k = 1; k < c.weights.length; k++) {
    const u = c.weights[k] / most, [x, y] = at(k);
    p.fade(Math.min(1, u) * 0.8 * (step === 2 ? part(t, 0, 0.6) : 1), () => { p.x.fillStyle = `rgb(${heat(0.35 + u * 0.4)})`; p.x.fillRect(x - q / 2, y - q / 2, q, q); });
  }
  p.x.strokeStyle = C.attn;
  if (step) for (const k of top) {
    const a = at(k), v = c.weights[k], path = to => { p.x.beginPath(); for (let i = 0; i <= 24; i++) p.x.lineTo(...bend(a, me, 20, 1 - (to * i) / 24)); p.x.stroke(); };
    if (step === 1) { p.x.lineWidth = 1.5; p.x.setLineDash([4, 5]); path(part(t, 0.1, 0.8)); p.x.setLineDash([]); }
    else { p.x.lineWidth = 1 + 5 * (v / most); p.fade(0.3 + 0.7 * (v / most), () => path(1)); }
    if (step === 3) for (let i = 0, n = Math.max(1, Math.round((v / most) * 5)); i < n; i++) { const f = t * 1.6 - (0.6 * i) / n; if (f > 0 && f < 1) p.dot(...bend(a, me, 20, f), 3.5, C.now); }
  }
  if (c.tok) p.box(me[0] - q / 2 - 2, me[1] - q / 2 - 2, q + 4, q + 4, { stroke: C.now, lw: 3, r: 2 });
  p.chip('[CLS]', ...cls, 64, { on: c.tok === 0 });
  if (step === 3) p.fade(part(t, 0.6, 1), () => p.box(me[0] - 38, me[1] - 22, 76, 44, { stroke: C.now, lw: 3, r: 10 }));
  if (step >= 2) p.fade(step === 2 ? part(t, 0.5, 1) : 1, () => {
    const s = p.narrow ? 46 : 60;
    top.slice(0, 3).forEach((k, i) => {
      const x = p.narrow ? 14 + i * 106 : cls[0] + 70, y = p.narrow ? y0 + S + 34 : y0 + 30 + i * 84;
      tile(p, c, k, x, y, s); p.box(x, y, s, s, { stroke: C.attn, r: 1 });
      p.text(pct(c.weights[k]), x + s + 8, y + s / 2, { bold: true });
    });
    p.text('Most attention', p.narrow ? 14 : cls[0] + 70, p.narrow ? y0 + S + 18 : y0 + 12, { size: 13, color: C.mut });
    p.text(`Layer ${c.l} · ${c.headName.toLowerCase()} · strongest 14 patches have lines`, p.W / 2, p.H - 10, { align: 'center', size: 12, color: C.mut, max: p.W - 10 });
  });
};
const attended = (p, c, t) => sum(p, t, [
  { name: `${c.who} before attention`, v: c.before, color: C.ink },
  { name: 'What attention collected', v: c.before.map((v, i) => c.middle[i] - v), color: C.attn },
  { name: `${c.who} after attention`, v: c.middle, color: C.ink },
]);

// ------------------------------------------------------------------ 3. neurons
const neuronGrid = (p, n) => { const k = n > 2000 ? (p.narrow ? 64 : 96) : p.narrow ? 32 : 48, rows = Math.ceil(n / k), s = Math.min((p.W - 24) / k, 222 / rows); return { k, rows, s, x: (p.W - k * s) / 2, y: 98 }; };
const neurons = step => (p, c, t) => {
  const g = neuronGrid(p, c.acts.length), w = p.W - 24, lit = step === 1 ? part(t, 0, 0.8) : 0, seen = step === 0 ? part(t, 0.35, 1) : 1;
  p.text(`${c.who}: ${c.middle.length} numbers go in`, 12, 14, { bold: true, max: w });
  p.strip(c.middle, 12, 28, w, 26);
  p.fade(step === 0 ? part(t, 0.1, 0.5) : 0.6, () => { for (let i = 0; i <= 16; i++) for (const j of [i - 3, i, i + 3]) if (j >= 0 && j <= 16) p.line(12 + (w * i) / 16, 56, g.x + (g.k * g.s * j) / 16, g.y - 3, C.line, 1); });
  for (let i = 0; i < c.acts.length * seen; i++) {
    p.x.fillStyle = `rgb(${heat(activationLevel(c.acts[i]) * lit)})`;
    p.x.fillRect(g.x + (i % g.k) * g.s, g.y + Math.floor(i / g.k) * g.s, g.s - 0.8, g.s - 0.8);
  }
  const fired = c.acts.filter(v => v > c.thr).length;
  p.fade(step ? part(t, 0.5, 0.8) : 1, () => p.text(step ? `${fired} of ${c.acts.length.toLocaleString()} fire above ${c.thr.toFixed(2)} (${pct(fired / c.acts.length)})` : `${c.acts.length.toLocaleString()} neurons, one square each`, p.W / 2, p.H - 14, { align: 'center', color: step ? C.now : C.mut }));
};
// One neuron up close. The curve is the real GELU; the learned pattern is a sketch, as the page does not load it.
const gelu = x => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));
const oneNeuron = (p, c, t) => {
  const v = c.knob ?? 1.5, w = p.W - 24, u = part(t, 0.45, 0.9), out = gelu(v), on = v > 0.5;
  p.text(`${c.who}: its numbers`, 12, 16, { bold: true, max: w });
  p.strip(c.middle, 12, 28, w, 22);
  p.fade(part(t, 0.1, 0.35), () => {
    p.text('× the pattern this neuron looks for (sketch)', 12, 68, { bold: true, color: C.attn, max: w });
    const n = Math.floor(w / 11), cw = w / n;
    for (let i = 0; i < n; i++) p.box(12 + i * cw, 80, cw - 1, 22, { fill: C.cell, stroke: C.attn, lw: 0.6, r: 1 });
  });
  p.fade(part(t, 0.3, 0.5), () => p.text(`added up: total ${num(v)}`, 12, 124, { bold: true, max: w }));
  const gx = p.narrow ? 14 : 40, gw = (p.narrow ? p.W * 0.6 : p.W * 0.5), y0 = 304, X = x => gx + ((x + 3) / 6) * gw, Y = o => y0 - o * 46;
  p.line(gx, y0, gx + gw, y0, C.line, 2); p.line(X(0), Y(3), X(0), y0 + 6, C.line, 1.5);
  p.x.strokeStyle = C.mut; p.x.lineWidth = 3; p.x.beginPath(); for (let i = 0; i <= 60; i++) p.x.lineTo(X(-3 + i / 10), Y(gelu(-3 + i / 10))); p.x.stroke();
  p.text('no match', gx, y0 + 22, { size: 12, color: C.mut }); p.text('good match', gx + gw, y0 + 22, { size: 12, color: C.mut, align: 'right' });
  p.text('the bend (GELU)', gx, 160, { size: 13, color: C.mut });
  p.fade(u, () => {
    p.line(X(v), y0, X(v), Y(out), C.now, 1.5); p.dot(X(v), Y(out), 7, C.now);
    const bx = gx + gw + (p.narrow ? 34 : 90), bh = Math.max(2, Math.max(0, out) * 46);
    p.box(bx, Y(3), 40, y0 - Y(3), { stroke: C.line, r: 4 });
    p.box(bx, y0 - bh, 40, bh, { fill: C.mlp, r: 3 });
    p.text(num(out), bx + 48, y0 - Math.max(8, bh - 8), { bold: true });
    p.text(on ? 'fires' : 'quiet', bx + 20, y0 + 22, { align: 'center', bold: true, color: on ? '#ff8068' : C.mut });
    p.text('output', bx + 20, Y(3) - 14, { align: 'center', size: 13, color: C.mut });
  });
};
const push = (p, c, t) => {
  const top = c.topNeurons.slice(0, 4), most = Math.max(top[0].v, 1e-6), bx = 74, bw = p.narrow ? 70 : 170, wx = bx + bw + 62;
  p.text('Neuron', 12, 18, { size: 13, color: C.mut }); p.text('How hard it fires', bx, 18, { size: 13, color: C.mut, max: bw + 40 }); p.text('Pushes toward', wx, 18, { size: 13, color: C.mut, max: p.W - wx });
  top.forEach((n, i) => {
    const y = 64 + i * 72, u = part(t, i * 0.12, i * 0.12 + 0.3);
    p.text(`#${n.i}`, 12, y, { bold: true });
    p.box(bx, y - 11, Math.max(2, (bw * n.v * u) / most), 22, { fill: C.mlp, r: 4 });
    p.text(n.v.toFixed(2), bx + (bw * n.v * u) / most + 8, y);
    p.fade(part(t, 0.35 + i * 0.12, 0.6 + i * 0.12), () => {
      let x = wx, line = 0;
      for (const s of n.words) {
        const cw = Math.min(p.width(s, 13) + 16, p.W - wx - 6);
        if (x + cw > p.W - 4) { x = wx; line++; }
        if (line > 1) break;
        p.box(x, y - 26 + line * 28, cw, 24, { fill: C.cell, stroke: C.line });
        p.text(s, x + cw / 2, y - 14 + line * 28, { size: 13, align: 'center', max: cw - 8 });
        x += cw + 5;
      }
      if (!n.words.length) p.text('loading…', wx, y, { color: C.mut });
    });
  });
};
const processed = (p, c, t) => sum(p, t, [
  { name: `${c.who} before the neurons`, v: c.middle, color: C.ink },
  { name: 'What the firing neurons add', v: c.middle.map((v, i) => c.after[i] - v), color: C.mlp },
  { name: `${c.who} leaving layer ${c.l}`, v: c.after, color: C.ink },
]);

// ------------------------------------------------------------------ 4. the answer
// Our peeks after each layer (hollow bars) against the one real answer (solid bar).
const ladder = (p, c, t) => {
  const n = c.guesses.length, rh = (p.H - 62) / n, lx = 68, bx = p.narrow ? 160 : 220, bw = p.W - bx - (p.narrow ? 56 : 170);
  c.guesses.forEach(([word, v], l) => p.fade(part(t, (0.8 * l) / n, (0.8 * l) / n + 0.2), () => {
    const real = l === n - 1, y = 14 + l * rh + (real ? 10 : 0), same = word === c.guesses[n - 1][0];
    p.text(real ? 'Answer' : `after L${l}`, 8, y, { size: 13, bold: real, color: real ? C.now : C.mut });
    p.text(word, lx + 6, y, { bold: same, color: same ? C.now : C.mut, max: bx - lx - 14 });
    p.box(bx, y - rh * 0.32, Math.max(3, bw * v), rh * 0.64, real ? { fill: C.now, r: 3 } : { stroke: C.mut, r: 3, lw: 1.2, dash: [4, 3] });
    p.text(pct(v), bx + bw * v + 7, y, { size: 13, color: real ? C.ink : C.mut });
    if (real) { p.line(8, y - rh * 0.5 - 5, p.W - 8, y - rh * 0.5 - 5, C.line); if (!p.narrow) p.text('the only real output', p.W - 10, y, { align: 'right', size: 13, color: C.now }); }
  }));
  p.text('Dashed: our peeks, which the model never sees. Solid: its answer.', p.W / 2, p.H - 14, { align: 'center', size: 12, color: C.mut, max: p.W - 10 });
};
const compare = step => (p, c, t) => {
  const n = c.finals.length, y0 = 116, rh = 44, lx = p.narrow ? 112 : 190, most = c.finals[0][1], bw = p.W - lx - 70;
  p.text(`${c.who} after the last layer`, 12, 14, { bold: true, max: p.W - 24 });
  p.strip(c.final, 12, 28, p.W - 24, 28);
  c.finals.forEach(([word, v], i) => {
    const y = y0 + i * rh, u = step ? part(t, i * 0.1, i * 0.1 + 0.4) : 0, on = step && i === 0 && t > 0.6;
    if (!step) p.fade(part(t, i * 0.1, i * 0.1 + 0.3), () => p.line(p.W - 24, 58, lx + 22 + p.width('how well does it match?'), y, C.line));
    p.chip(word, lx / 2 + 2, y, lx - 12, { on, h: 32 });
    if (step) { p.box(lx + 4, y - 12, Math.max(2, (bw * v * u) / most), 24, { fill: on ? C.now : C.fire, r: 4 }); p.text(pct(v * u), lx + 12 + (bw * v * u) / most, y, { bold: i === 0 }); }
    else p.fade(part(t, 0.3 + i * 0.1, 0.6 + i * 0.1), () => p.text('how well does it match?', lx + 12, y, { color: C.mut, max: p.W - lx - 16 }));
  });
  const rest = 1 - c.finals.reduce((a, [, v]) => a + v, 0);
  p.text(step ? `The other ${(c.ex.dims.V - n).toLocaleString()} options share the remaining ${pct(rest)}` : `…and ${(c.ex.dims.V - n).toLocaleString()} more. Only the top ${n} are drawn.`, p.W / 2, p.H - 14, { align: 'center', size: 13, color: C.mut, max: p.W - 10 });
};
const again = (p, c, t) => {
  const words = c.tokens.slice(Math.max(0, c.tok - (p.narrow ? 3 : 7)), c.tok + 1), all = [...words, c.finals[0][0]], ws = all.map(s => Math.max(34, p.width(s, 14, true) + 18));
  const total = ws.reduce((a, b) => a + b + 6, -6), k = Math.min(1, (p.W - 24) / total);
  let x = (p.W - total * k) / 2;
  const y = 120, u = part(t, 0, 0.45);
  all.forEach((s, i) => {
    const w = ws[i] * k, last = i === all.length - 1, cx = x + w / 2;
    if (last) p.chip(s, cx, lerp(250, y, u), w, { on: true }); else p.chip(s, cx, y, w);
    x += (ws[i] + 6) * k;
  });
  p.box(p.W / 2 - 90, 232, 180, 48, { fill: C.panel, stroke: C.attn }); p.text(c.ex.title, p.W / 2, 256, { align: 'center', bold: true });
  p.fade(part(t, 0.5, 0.9), () => { p.arrow(p.W / 2 - 60, y + 26, p.W / 2 - 60, 228, C.now); p.text('run the longer text again', p.W / 2 - 46, 182, { color: C.now, max: p.W / 2 + 40 }); });
};
const verdict = (p, c, t) => {
  const S = Math.min(230, p.W * 0.46), y = (p.H - S) / 2 - 6, x = p.W / 2 + 20;
  p.x.drawImage(c.img, p.W / 2 - S - 10, y, S, S);
  p.fade(part(t, 0.1, 0.5), () => { p.text('The model says', x, y + 30, { color: C.mut }); p.text(c.finals[0][0], x, y + 62, { size: p.narrow ? 20 : 28, bold: true, color: C.now, max: p.W - x - 6 }); p.text(`${pct(c.finals[0][1])} sure`, x, y + 94, {}); });
  p.fade(part(t, 0.5, 1), () => { p.text('Next best', x, y + 138, { size: 13, color: C.mut }); c.finals.slice(1, 3).forEach(([s, v], i) => p.text(`${s} ${pct(v)}`, x, y + 162 + i * 24, { max: p.W - x - 6 })); });
};

export const SCENES = {
  text: { intro: [sentence, chances, clue(false), route(false)], wrap: [clue(true), additions, route(true)], embed: [textTokens, textIds, textLookup, position], attn: [attendText(0), threeRoles, queryMeetsKeys, attendText(2), attendText(3), attended], mlp: [neurons(0), oneNeuron, neurons(1), push, processed], output: [ladder, compare(0), compare(1), again] },
  vision: { intro: [picture, chances, emptySpot, route(false)], wrap: [looked, additions, route(true)], embed: [cutUp, zoom, colours, unroll, filterScores, position], attn: [attendImage(0), threeRoles, attendImage(1), attendImage(2), attendImage(3), attended], mlp: [neurons(0), oneNeuron, neurons(1), push, processed], output: [ladder, compare(0), compare(1), verdict] },
};

