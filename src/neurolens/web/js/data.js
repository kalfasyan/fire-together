// Loading and decoding payloads produced by neurolens.payload.

const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

export async function fetchJSON(url, onProgress = () => {}, init) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  const total = r.headers.get('content-encoding') ? 0 : +r.headers.get('content-length') || 0, // a compressed size would not match
     reader = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onProgress(got, total);
  }
  return JSON.parse(await new Blob(parts).text());
}

// The model step at slider position s, for L layers: 0 = embeddings, then attention / MLP of each
// layer, then the output. Embeddings count as layer 0 and the output as the last layer.
export const layerOf = (s, L) => Math.min(L - 1, Math.max(0, Math.floor((s - 1) / 2)));
export const phaseOf = (s, L) => (s === 0 ? 'embed' : s > 2 * L ? 'output' : s % 2 ? 'attn' : 'mlp');
export const lensIndex = (s, L) => Math.min(L, Math.floor(s / 2));
export const stageLabel = (s, L) => ({ embed: 'Embed', output: 'Output', attn: `L${layerOf(s, L)} · attention`, mlp: `L${layerOf(s, L)} · MLP` })[phaseOf(s, L)];

// Every float16 bit pattern as a number (Float16Array is still too new to rely on).
const HALF = Float32Array.from({ length: 65536 }, (_, h) => {
  const sign = h >> 15 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
  return sign * (e === 0 ? m * 2 ** -24 : e === 31 ? (m ? NaN : Infinity) : (1 + m / 1024) * 2 ** (e - 15));
});

// Activations with `inner` values per layer.
class HalfTensor {
  constructor(b64, inner) { this.bits = new Uint16Array(bytes(b64).buffer); this.inner = inner; }
  at(l, i) { return HALF[this.bits[l * this.inner + i]]; }
  slice(l, start, n) {
    const off = l * this.inner + start;
    return Float32Array.from(this.bits.subarray(off, off + n), h => HALF[h]);
  }
}

export class Example {
  constructor(d) {
    Object.assign(this, d);
    const { T, D, F } = d.dims;
    this.resid = new HalfTensor(d.resid, T * D);
    this.residMid = new HalfTensor(d.resid_mid, T * D);
    this.mlp = new HalfTensor(d.mlp, T * F);
    this.content = new HalfTensor(d.content, T * D);
    this.filterBytes = d.filters ? bytes(d.filters) : null; // (D,P,P,3)
    this.full = d.attn ? bytes(d.attn) : null; // (L,H,T,T)
    if (d.q) for (const n of ['q', 'k', 'v']) this[n] = new HalfTensor(d[n], d.dims.H * T * (D / d.dims.H));
    this.mean = d.attn_mean ? bytes(d.attn_mean) : null; // (L,T,T)
    this.row0 = d.attn_row0 ? bytes(d.attn_row0) : null; // (L,H,T)
  }
  mlpRow(l, t) { return this.mlp.slice(l, t * this.dims.F, this.dims.F); }
  mlpAt(l, t, f) { return this.mlp.at(l, t * this.dims.F + f); }
  residRow(which, l, t) { const D = this.dims.D; return (which === 'mid' ? this.residMid : this.resid).slice(l, t * D, D); }
  // One head's query, key or value (which = 'q' | 'k' | 'v') for token t.
  headVector(which, l, h, t) { const { D, H, T } = this.dims, n = D / H; return this[which].slice(l, (h * T + t) * n, n); }
  // Has per-head attention for query t?
  hasHeads(t) { return !!this.full || t === 0; }
  // Attention weights from query t over all keys; h < 0 means the mean over heads.
  attnRow(l, h, t) {
    const { H, T } = this.dims, out = new Float32Array(T);
    if (this.full) {
      const hs = h < 0 ? [...Array(H).keys()] : [h];
      for (const hh of hs) {
        const off = ((l * H + hh) * T + t) * T;
        for (let k = 0; k < T; k++) out[k] += this.full[off + k] / 255 / hs.length;
      }
    } else if (h >= 0 && t === 0) {
      const off = (l * H + h) * T;
      for (let k = 0; k < T; k++) out[k] = this.row0[off + k] / 255;
    } else {
      const off = (l * T + t) * T;
      for (let k = 0; k < T; k++) out[k] = this.mean[off + k] / 255;
    }
    return out;
  }
  // Logit-lens top-k at residual index li for token t, as [label, probability].
  readout(li, t) { return this.lens.ids[li][t].map((id, j) => [this.vocab[id] ?? '?', this.lens.p[li][t][j]]); }
  prediction() { const { L, T } = this.dims; return this.vocab[this.lens.ids[L][this.kind === 'text' ? T - 1 : 0][0]] ?? ''; }
}

export class NeuronDictionary {
  constructor(d) { this.k = d.k; this.vocab = d.vocab; this.top = new Uint16Array(bytes(d.top).buffer); }
  outputs(l, f, F) { const off = (l * F + f) * this.k; return Array.from(this.top.subarray(off, off + this.k), i => this.vocab[i] ?? '?'); }
}
