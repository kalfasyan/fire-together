// Small drawing toolkit for the lesson scenes: a canvas with named colours, vectors, chips and wires.

import { BASE, NEG, POS, cssVar, mix } from './colors.js';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, f) => a + (b - a) * f;
// Eased progress of t through the window a..b of a step.
export const part = (t, a, b) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export const C = { ink: cssVar('--ink'), mut: cssVar('--mut'), line: cssVar('--line'), cell: cssVar('--cell'), panel: cssVar('--panel'), bg: cssVar('--bg'), attn: cssVar('--c2'), mlp: cssVar('--c4'), now: cssVar('--c3'), fire: cssVar('--c1') };
export const css = c => `rgb(${c.map(Math.round)})`;

export class Pen {
  constructor(canvas) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = canvas.clientWidth || 340;
    this.H = canvas.clientHeight || 360;
    canvas.width = this.W * dpr; canvas.height = this.H * dpr;
    this.x = canvas.getContext('2d');
    this.x.scale(dpr, dpr);
    this.narrow = this.W < 520;
  }
  // Draw `fn` at reduced opacity; skipped entirely at 0.
  fade(a, fn) { if (a <= 0) return; const { x } = this, old = x.globalAlpha; x.globalAlpha = old * Math.min(1, a); fn(); x.globalAlpha = old; }
  font(size, bold) { this.x.font = `${bold ? 600 : 400} ${size}px "Red Hat Text", system-ui, sans-serif`; }
  width(s, size = 14, bold = false) { this.font(size, bold); return this.x.measureText(s).width; }
  text(s, x, y, { size = 14, color = C.ink, align = 'left', bold = false, max = 0 } = {}) {
    const c = this.x;
    this.font(size, bold);
    s = String(s);
    if (max) { const full = s; while (s.length > 1 && c.measureText(s).width > max) s = `${full.slice(0, s.length - 2)}…`; }
    c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
    c.fillText(s, x, y);
  }
  box(x, y, w, h, { fill, stroke, lw = 1.5, r = 7, dash } = {}) {
    const c = this.x;
    c.beginPath(); c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.setLineDash(dash ?? []); c.stroke(); c.setLineDash([]); }
  }
  line(x1, y1, x2, y2, color = C.mut, lw = 1.5) { const c = this.x; c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  arrow(x1, y1, x2, y2, color = C.mut, lw = 2) {
    const a = Math.atan2(y2 - y1, x2 - x1), c = this.x;
    this.line(x1, y1, x2, y2, color, lw);
    c.fillStyle = color; c.beginPath(); c.moveTo(x2, y2);
    for (const d of [2.6, -2.6]) c.lineTo(x2 + 9 * Math.cos(a + d), y2 + 9 * Math.sin(a + d));
    c.fill();
  }
  dot(x, y, r, color) { const c = this.x; c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  // A token as a labelled chip, centred on x.
  chip(s, x, y, w, { on = false, color = C.line, dim = false, h = 34 } = {}) {
    this.box(x - w / 2, y - h / 2, w, h, { fill: on ? C.now : C.cell, stroke: on ? C.now : color });
    this.text(s, x, y, { align: 'center', color: on ? C.bg : dim ? C.mut : C.ink, bold: on, max: w - 8 });
  }
  // A vector as a row of cells, as many of its first numbers as fit: teal negative, coral positive.
  strip(v, x, y, w, h, { ref = 0, upto = 1 } = {}) {
    const n = Math.min(v.length, Math.floor(w / 11)), cw = w / n;
    ref ||= spread(v, n);
    for (let i = 0; i < Math.floor(n * upto + 1e-6); i++) {
      this.x.fillStyle = css(mix(BASE, v[i] < 0 ? NEG : POS, Math.min(1, Math.abs(v[i]) / ref)));
      this.x.fillRect(x + i * cw, y, cw - 1, h);
    }
    return n;
  }
}

// Colour reference: the bulk of the visible values, so a few outliers don't hide the rest.
export function spread(v, n = v.length) {
  const a = Float32Array.from(v.subarray(0, n), Math.abs).sort();
  return (a[Math.floor(a.length * 0.9)] || 1) * 1.3;
}

// Point at fraction f of the curve used for attention wires.
export const bend = (a, b, lift, f) => {
  const g = 1 - f, mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - lift;
  return [g * g * a[0] + 2 * g * f * mx + f * f * b[0], g * g * a[1] + 2 * g * f * my + f * f * b[1]];
};
