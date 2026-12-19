// "Meet the model": history, sources and size of each supported checkpoint.
// Facts come from the linked papers and model cards; parameter counts are computed from the model's shapes.

import { $, esc } from './views.js';

const PAPERS = {
  transformer: { year: 2017, name: 'Transformer', what: 'Attention replaces older sequence networks. Built for translation.', cite: 'Vaswani et al. (2017). Attention Is All You Need.', url: 'https://arxiv.org/abs/1706.03762' },
  gpt2: { year: 2019, name: 'GPT-2', what: 'Trained only to predict the next token, it starts to do other language tasks.', cite: 'Radford, Wu, Child, Luan, Amodei, Sutskever (2019). Language Models are Unsupervised Multitask Learners. OpenAI.', url: 'https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf' },
  distil: { year: 2019, name: 'DistilBERT, DistilGPT2', what: 'A small model learns by imitating a larger one.', cite: 'Sanh, Debut, Chaumond, Wolf (2019). DistilBERT, a distilled version of BERT: smaller, faster, cheaper and lighter.', url: 'https://arxiv.org/abs/1910.01108' },
  vit: { year: 2020, name: 'Vision Transformer (ViT)', what: 'The same design reads images, cut into patches.', cite: 'Dosovitskiy et al. (2020). An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale.', url: 'https://arxiv.org/abs/2010.11929' },
  deit: { year: 2020, name: 'DeiT', what: 'A ViT that needs far fewer training images.', cite: 'Touvron, Cord, Douze, Massa, Sablayrolles, Jégou (2020). Training data-efficient image transformers & distillation through attention.', url: 'https://arxiv.org/abs/2012.12877' },
};
const DEIT = {
  paper: 'deit', by: 'Facebook AI (now Meta)', code: 'https://github.com/facebookresearch/deit', license: 'Apache 2.0',
  trained: 'ImageNet-1k: about 1 million photos with 1,000 labels',
  story: ['The first Vision Transformers were trained on hundreds of millions of images. Few groups could afford that.', 'DeiT showed that a transformer can learn from ImageNet alone, on a single computer in less than three days.'],
  more: '<p>The paper is also known for <b>distillation</b>: an extra token learns from a teacher network. The version on this page is the plain one, without that token. The distilled models are separate downloads.</p>',
};
const MODELS = {
  gpt2: {
    paper: 'gpt2', hf: 'openai-community/gpt2', by: 'OpenAI', code: 'https://github.com/openai/gpt-2', license: 'MIT', context: 1024,
    trained: 'WebText: 8 million web pages, 40 GB of text, Wikipedia left out',
    story: ['GPT-2 was trained on one task: guess the next token of a web page. Nobody told it how to translate or answer questions.', 'The surprise was that it began to do such tasks anyway, and that larger versions did them better. The paper describes four sizes. This page runs the smallest.'],
    more: '<p><b>Why was it in the news?</b> In February 2019 OpenAI held back the large version, citing worries about misuse, and released only this small one. Larger versions followed in stages. <a href="https://openai.com/index/better-language-models/" target="_blank" rel="noopener">Read the announcement</a>.</p><p><b>What changed from the 2017 design?</b> The 2017 Transformer had two halves, one to read and one to write. GPT-2 keeps only the writing half, and normalises the numbers before each block instead of after it.</p><p><b>Why do some sources say 117M parameters?</b> The paper lists 117M for this size. Counting the published weights gives about 124M, the number shown here.</p><p>OpenAI warns that GPT-2 does not separate fact from fiction, and that it repeats biases found in its training text.</p>',
  },
  distilgpt2: {
    paper: 'distil', hf: 'distilbert/distilgpt2', by: 'Hugging Face', code: 'https://github.com/huggingface/transformers', license: 'Apache 2.0', context: 1024,
    trained: 'OpenWebText: an open copy of the kind of data used for GPT-2',
    story: ['DistilGPT2 learned by imitating the smallest GPT-2. This is called knowledge distillation.', 'It has half the layers, so it runs faster and gives up some quality.'],
    more: '<p>The method follows the DistilBERT paper linked here. On the WikiText-103 test, perplexity (lower is better) is 21.1, against 16.3 for GPT-2.</p>',
  },
  'deit-tiny': { ...DEIT, hf: 'facebook/deit-tiny-patch16-224', score: '72.2% of ImageNet test photos right on the first guess, 91.1% within five guesses' },
  'deit-small': { ...DEIT, hf: 'facebook/deit-small-patch16-224', score: '79.9% of ImageNet test photos right on the first guess, 95.0% within five guesses' },
  'vit-base': {
    paper: 'vit', hf: 'google/vit-base-patch16-224', by: 'Google Research', code: 'https://github.com/google-research/vision_transformer', license: 'Apache 2.0',
    trained: 'ImageNet-21k (14 million photos), then ImageNet-1k (1 million photos, 1,000 labels)',
    story: ['Before ViT, image models were mostly convolutional networks, which look at small neighbourhoods first.', 'ViT cut the image into patches and used a plain transformer. With enough training images it matched or beat the best convolutional networks.'],
    more: '<p>The title says it all: an image is worth 16x16 words. Each 16 × 16 patch plays the role of a word.</p>',
  },
};

// Parameters by part, from the shapes alone (the totals match the published weights).
export function parameters({ kind, dims: { L, D, F, V, T }, patch }, context) {
  const input = kind === 'text' ? (V + context) * D : (3 * patch ** 2 + 1) * D + (T + 1) * D;
  return [
    ['Input table and positions', input, '--mut'],
    ['Attention', L * (4 * D * D + 4 * D), '--c2'],
    ['Neurons (MLP)', L * (2 * D * F + F + D), '--c4'],
    ['Output and scaling', (2 * L + 1) * 2 * D + (kind === 'text' ? 0 : V * D + V), '--c3'],
  ];
}

const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
const millions = v => (v >= 1e5 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e6).toFixed(2)}M`);

export function renderAbout({ ex }) {
  const m = MODELS[ex.model], box = $('about');
  box.hidden = !m;
  if (!m || box.dataset.model === ex.model) return;
  box.dataset.model = ex.model;
  const parts = parameters(ex, m.context), total = parts.reduce((a, p) => a + p[1], 0), paper = PAPERS[m.paper], { L, D, F, H, V } = ex.dims;
  const facts = [['Made by', m.by], ['Paper', `${paper.year}`], ['Trained on', m.trained], ['Size', `${(total / 1e6).toFixed(1)} million learned numbers`], ['Shape', `${L} layers, ${H} heads, ${D} numbers per token, ${F.toLocaleString()} neurons per layer`], [ex.kind === 'text' ? 'Vocabulary' : 'Can name', `${V.toLocaleString()} ${ex.kind === 'text' ? 'tokens' : 'classes'}`], ...(m.score ? [['Accuracy', m.score]] : []), ['Licence', m.license]];
  box.innerHTML = `<h2>Meet the model: ${esc(ex.title)}</h2>
    <div class="aboutgrid">
      <div>${m.story.map(s => `<p>${s}</p>`).join('')}
        <div class="links">${link(`https://huggingface.co/${m.hf}`, 'Model card on Hugging Face')}${link(paper.url, 'Read the paper')}${link(m.code, 'Original code')}</div>
        <details><summary>More about this model</summary><div>${m.more}</div></details>
      </div>
      <dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    </div>
    <h3>Where its ${millions(total)} learned numbers sit</h3>
    <div class="sizes" role="img" aria-label="${parts.map(([k, v]) => `${k} ${millions(v)}`).join(', ')}">${parts.map(([, v, c]) => `<i style="flex:${v / total};background:var(${c})"></i>`).join('')}</div>
    <div class="sizekey">${parts.map(([k, v, c]) => `<span><i style="background:var(${c})"></i>${k} <b>${millions(v)}</b> (${v / total < 0.001 ? 'under 0.1' : ((v / total) * 100).toFixed(0)}%)</span>`).join('')}</div>${ex.kind === 'text' ? '<p class="note">GPT-2 uses the input table again at the output, so it is counted once.</p>' : ''}
    <h3>How we got here</h3>
    <ol class="history">${Object.entries(PAPERS).map(([k, p]) => `<li class="${k === m.paper ? 'here' : ''}"><span>${p.year}</span><b>${p.name}</b><p>${p.what}</p></li>`).join('')}</ol>
    <details><summary>Sources and full citations</summary><div><ul>${Object.values(PAPERS).map(p => `<li>${link(p.url, esc(p.cite))}</li>`).join('')}<li>${link('https://arxiv.org/abs/1606.08415', 'Hendrycks, Gimpel (2016). Gaussian Error Linear Units (GELUs).')} The neuron's bend.</li><li>${link('https://arxiv.org/abs/1607.06450', 'Ba, Kiros, Hinton (2016). Layer Normalization.')} The rescaling before each block.</li><li>${link('https://arxiv.org/abs/2202.05262', 'Meng, Bau, Andonian, Belinkov (2022). Locating and Editing Factual Associations in GPT.')} Where facts are recalled.</li><li>${link('https://arxiv.org/abs/2303.08112', 'Belrose et al. (2023). Eliciting Latent Predictions from Transformers with the Tuned Lens.')} On peeking at middle layers.</li></ul></div></details>`;
}
