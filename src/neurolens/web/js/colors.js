// Palette read from CSS custom properties, so the page theme stays in one place.

const css = getComputedStyle(document.documentElement);
export const cssVar = n => css.getPropertyValue(n).trim();
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

export const BASE = rgb(cssVar('--cell'));
export const NEG = rgb(cssVar('--c2'));
export const POS = rgb(cssVar('--c4'));
const STOPS = [BASE, ...['--c1', '--c2', '--c3', '--c4'].map(n => rgb(cssVar(n)))];

export const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

function ramp(u) {
  const x = Math.max(0, Math.min(1, u)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x));
  return mix(STOPS[i], STOPS[i + 1], x - i).map(Math.round);
}
export const LUT = Array.from({ length: 256 }, (_, i) => ramp(i / 255));
export const heat = u => LUT[Math.round(Math.max(0, Math.min(1, u)) * 255)];

// Activation magnitude onto 0..1, compressing 0..4+ logarithmically.
export const activationLevel = v => (v <= 0 ? 0 : Math.log1p(v) / Math.log1p(4));
