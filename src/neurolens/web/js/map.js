// The architecture map: the whole model as a diagram, and the selected layer opened up.
// Every stage (embeddings, then attention / MLP of each layer) is a clickable part.

import { layerOf, phaseOf } from './data.js';
import { $, esc, shown, short } from './views.js';

const LEFT = 112, RIGHT = 120, MIN_LAYER = 72, BOX = 34, LINE = 128, GUESS = 182, ADDS = 250, FIRES = 300, HEIGHT = 308;
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function renderMap(app) {
  const { ex, S } = app, { L, F } = ex.dims, t = S.tok, svg = $('mapsvg');
  const W = Math.max($('mapbox').clientWidth, LEFT + RIGHT + L * MIN_LAYER), lw = (W - LEFT - RIGHT) / L;
  const label = s => (ex.kind === 'text' ? shown(s).trim() || '␣' : short(s));
  const adds = [ex.norms.attn_out, ex.norms.mlp_out].map(n => n.map(r => r[t]));
  const fires = Array.from({ length: L }, (_, l) => ex.mlpRow(l, t).filter(v => v > S.thr).length / F);
  const most = Math.max(...adds.flat(), 1e-6), mostFires = Math.max(...fires, 1e-6);
  const answer = ex.readout(L, t)[0][0];
  const centre = s => (s === 0 ? 52 : s > 2 * L ? W - 47 : LEFT + layerOf(s, L) * lw + lw * (s % 2 ? 0.27 : 0.73));
  const part = (s, cls, text, hint) => {
    const c = centre(s), w = s ? BOX : 76, y = s ? 56 : LINE - 18;
    const wires = s ? `<path d="M${c - 10} ${LINE}V92M${c + 10} 92V${LINE - 7}"/><circle cx="${c + 10}" cy="${LINE}" r="7"/><path d="M${c + 6} ${LINE}h8M${c + 10} ${LINE - 4}v8"/>` : '';
    const hit = s ? `<rect class="hit" x="${c - lw * 0.23}" y="48" width="${lw * 0.46}" height="104"/>` : ''; // the whole half-layer is clickable
    return `<g class="part ${cls}" data-s="${s}"><title>${esc(hint)}</title>${hit}${wires}<rect x="${c - w / 2}" y="${y}" width="${w}" height="36" rx="7"/><text x="${c}" y="${y + 23}">${text}</text></g>`;
  };
  const bar = (s, y, h, cls, hint) => `<rect class="${cls}" x="${centre(s) - 9}" y="${y - h}" width="18" height="${Math.max(1, h)}" rx="2"><title>${esc(hint)}</title></rect>`;

  let s = `<line class="stream" x1="90" x2="${W - RIGHT + 14}" y1="${LINE}" y2="${LINE}"/><line class="stream lit" id="lit" x1="90" y1="${LINE}" y2="${LINE}"/>`;
  s += `<text class="row" x="4" y="${GUESS}">Our peek*</text><text class="row" x="4" y="${ADDS - 8}">Amount added</text><text class="row" x="4" y="${FIRES - 4}">Neurons firing</text>`;
  for (let l = 0; l < L; l++) {
    const x = LEFT + l * lw, guess = ex.readout(l + 1, t)[0][0];
    s += `<rect class="frame" data-l="${l}" x="${x + 2}" y="22" width="${lw - 4}" height="132" rx="10"/><text class="name" data-l="${l}" x="${x + lw / 2}" y="42">Layer ${l}</text>`;
    s += part(2 * l + 1, 'attn', 'Attn', `Layer ${l} attention`) + part(2 * l + 2, 'mlp', 'MLP', `Layer ${l} MLP: ${F} neurons`);
    s += `<text class="guess${guess === answer ? ' final' : ''}" x="${x + lw / 2}" y="${GUESS}"><title>${esc(label(guess))}</title>${esc(clip(label(guess), Math.floor(lw / 7.5)))}</text>`;
    s += bar(2 * l + 1, ADDS, (adds[0][l] / most) * 46, 'battn', `Layer ${l} attention adds ${adds[0][l].toFixed(1)}`);
    s += bar(2 * l + 2, ADDS, (adds[1][l] / most) * 46, 'bmlp', `Layer ${l} MLP adds ${adds[1][l].toFixed(1)}`);
    s += bar(2 * l + 2, FIRES, (fires[l] / mostFires) * 30, 'bfire', `${(fires[l] * 100).toFixed(1)}% of layer ${l} neurons fire above ${S.thr.toFixed(2)}`);
  }
  s += part(0, 'emb', 'Embed', 'Embeddings: the input turned into numbers');
  s += `<g class="part out" data-s="${2 * L + 1}"><title>Final output for the selected token: ${esc(label(answer))}</title><rect x="${W - RIGHT + 14}" y="${LINE - 24}" width="${RIGHT - 18}" height="48" rx="7"/><text class="small" x="${W - 47}" y="${LINE - 6}">Output</text><text x="${W - 47}" y="${LINE + 13}">${esc(clip(label(answer), 13))}</text></g>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${HEIGHT}`);
  svg.style.width = `${W}px`;
  svg.innerHTML = s;
  svg.querySelectorAll('[data-s]').forEach(g => { g.onclick = () => app.jump(+g.dataset.s); });
  svg._geom = { centre, end: W - RIGHT + 14 };
  moveMap(app);
}

// Light up everything the input has passed through so far, and describe the current part.
export function moveMap(app) {
  const { ex, S } = app, { L, D, F, H } = ex.dims, svg = $('mapsvg'), g = svg._geom;
  if (!g) return;
  const now = S.stage, l = layerOf(now, L), phase = phaseOf(now, L);
  svg.querySelectorAll('.part').forEach(p => {
    const s = +p.dataset.s;
    p.classList.toggle('now', s === now);
    p.classList.toggle('ahead', s > now);
  });
  svg.querySelectorAll('[data-l]').forEach(f => f.classList.toggle('open', (phase === 'attn' || phase === 'mlp') && +f.dataset.l === l));
  svg.querySelector('#lit').setAttribute('x2', phase === 'output' ? g.end : g.centre(now) + (now ? 10 : 38));
  const box = $('mapbox'), x = g.centre(now);
  if (box.scrollWidth > box.clientWidth) box.scrollLeft = x - box.clientWidth / 2;

  const text = ex.kind === 'text', unit = text ? 'token' : 'patch';
  $('heretitle').textContent = { embed: 'Before layer 0', attn: `Layer ${l} · attention`, mlp: `Layer ${l} · neurons (MLP)`, output: 'After the last layer' }[phase];
  const step = (s, cls, name, sub) => `<button class="${cls}${s === now ? ' now' : ''}" data-s="${s}" aria-pressed="${s === now}"><b>${name}</b><small>${sub}</small></button>`;
  const arrow = '<i aria-hidden="true">→</i>', plus = '<i class="plus" title="added to the stream">+</i>';
  $('inside').innerHTML = phase === 'embed'
    ? `<span class="io">${text ? 'Tokens' : 'Image patches'}</span>${arrow}${step(0, 'emb', 'Embed', `${D} numbers per ${unit}`)}${arrow}<span class="io">Layer 0</span>`
    : phase === 'output' ? `<span class="io">From layer ${L - 1}</span>${arrow}${step(2 * L + 1, 'out', 'Output', `compare with ${ex.dims.V.toLocaleString()} ${text ? 'tokens' : 'classes'}`)}${arrow}<span class="io">${text ? 'Next token' : 'Class'}</span>`
    : `<span class="io">${l ? `From layer ${l - 1}` : 'From embeddings'}</span>${arrow}${step(2 * l + 1, 'attn', 'Attention', `${H} heads · mixes ${text ? 'tokens' : 'patches'}`)}${plus}${arrow}${step(2 * l + 2, 'mlp', 'MLP', `${D} → ${F.toLocaleString()} neurons → ${D}`)}${plus}${arrow}<span class="io">${l === L - 1 ? 'To output' : `To layer ${l + 1}`}</span>`;
  $('inside').querySelectorAll('[data-s]').forEach(b => { b.onclick = () => app.jump(+b.dataset.s); });
}
