// Square-cell canvas grids for neurons and residual dimensions.

import { BASE, NEG, POS, activationLevel, cssVar, heat, mix } from './colors.js';

const columns = n => 2 ** Math.round(Math.log2(Math.sqrt((n * 4) / 3)));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function paint(canvas, n, colourOf, ring = -1) {
  const k = columns(n), rows = Math.ceil(n / k), w = canvas.clientWidth || 300;
  const dpr = Math.min(2, devicePixelRatio || 1), cell = (w / k) * dpr, gap = cell > 6 ? 1 : 0;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(rows * cell);
  canvas.style.height = `${(rows * cell) / dpr}px`;
  const x = canvas.getContext('2d');
  x.fillStyle = cssVar('--bg');
  x.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colourOf(i);
    x.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    x.fillRect((i % k) * cell, Math.floor(i / k) * cell, cell - gap, cell - gap);
  }
  if (ring >= 0) {
    x.strokeStyle = '#fff';
    x.lineWidth = Math.max(2, cell / 4);
    x.strokeRect((ring % k) * cell - 1, Math.floor(ring / k) * cell - 1, cell + 1, cell + 1);
  }
  canvas._grid = { k, cell, n };
}

// Index of the cell under a pointer event, or -1.
export function cellAt(canvas, e) {
  const g = canvas._grid;
  if (!g) return -1;
  const r = canvas.getBoundingClientRect(), s = canvas.width / r.width;
  const i = Math.floor(((e.clientY - r.top) * s) / g.cell) * g.k + Math.floor(((e.clientX - r.left) * s) / g.cell);
  return i >= 0 && i < g.n ? i : -1;
}

// A fingertip covers many squares: take the strongest neuron under it.
export function touchedNeuron(canvas, e, vals, reach = 14) {
  const g = canvas._grid, r = canvas.getBoundingClientRect();
  if (!g) return -1;
  const size = (g.cell * r.width) / canvas.width, x = (e.clientX - r.left) / size, y = (e.clientY - r.top) / size, d = reach / size;
  let best = cellAt(canvas, e);
  for (let i = 0; i < g.n; i++) if (Math.hypot((i % g.k) + 0.5 - x, Math.floor(i / g.k) + 0.5 - y) <= d && (best < 0 || vals[i] > vals[best])) best = i;
  return best;
}

// MLP neurons: heat colours; animated "spike" when values change.
export class NeuronGrid {
  constructor(canvas) { this.canvas = canvas; this.cur = null; this.raf = 0; }
  show(target, { threshold, ring = -1, animate = true }) {
    const from = this.cur?.length === target.length ? this.cur : new Float32Array(target.length);
    const t0 = performance.now(), still = !animate || reduceMotion.matches;
    cancelAnimationFrame(this.raf);
    const frame = now => {
      const t = still ? 1 : Math.min(1, (now - t0) / 420), e = 1 - (1 - t) ** 3;
      const flash = still ? 0 : Math.max(0, 0.55 * (1 - t * 2.2));
      const cur = target.map((v, i) => from[i] + (v - from[i]) * e);
      this.cur = cur;
      paint(this.canvas, cur.length, i => {
        const v = cur[i];
        let c = v < 0 ? mix(BASE, NEG, Math.min(1, -v * 2) * 0.35) : heat(activationLevel(v));
        if (flash && v > threshold) c = mix(c, [255, 255, 255], flash);
        return c;
      }, ring);
      if (t < 1) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }
}

// Residual stream: diverging colours scaled to the bulk of the values; outliers saturate.
export function drawResidual(canvas, vals) {
  const sorted = Float32Array.from(vals, Math.abs).sort();
  const ref = (sorted[Math.floor(sorted.length * 0.95)] || 1) * 1.6;
  paint(canvas, vals.length, i => mix(BASE, vals[i] < 0 ? NEG : POS, Math.min(1, Math.abs(vals[i]) / ref)));
  canvas._vals = vals;
}
