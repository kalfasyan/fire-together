// Plain-language definitions. In captions, term('key') makes a word that explains itself when tapped
// or hovered; the same entries fill the word list at the bottom of the page.

import { $, hideTip, showTip } from './views.js';

export const TERMS = {
  token: ['Token', 'One unit of input: a word, a piece of a word, or an image patch.'],
  vector: ['Vector', 'A list of numbers. The model stores each token as one vector.'],
  embedding: ['Embedding', 'The vector a token starts with, before any layer has run.'],
  layer: ['Layer', 'One attention block followed by one block of neurons. The model stacks several, each with its own learned numbers.'],
  attention: ['Attention', 'The step where tokens exchange information. Each token decides which others to listen to.'],
  query: ['Query', 'What a token is looking for. A short list of numbers made from the token. It is compared with the keys of other tokens.'],
  key: ['Key', 'What a token can be found by, like a label on a folder. If it matches a query, that token gets attention.'],
  value: ['Value', 'What a token hands over when it gets attention, like the pages inside the folder.'],
  head: ['Attention head', 'One independent search with its own queries, keys and values. A layer runs several at once.'],
  score: ['Score', 'One number that says how well two lists of numbers match: multiply them pairwise and add up. Also called a logit at the output.'],
  softmax: ['Softmax', 'A formula that turns any scores into positive shares that add up to 100%. Higher scores get much larger shares.'],
  mlp: ['MLP', 'Multi-layer perceptron: the block of neurons in each layer. It is a small feed-forward network applied to each token separately.'],
  neuron: ['Neuron', 'One pattern detector. It outputs a high number when its pattern is present in the token.'],
  activation: ['Activation', 'The output of a neuron: how strongly it responds to the current token.'],
  stream: ['Residual stream', 'The running total of a token. Every block reads it and adds its result to it.'],
  lens: ['Logit lens', 'Our measuring trick: run the final output step early, on unfinished numbers, to peek at where the model is heading.'],
  cls: ['[CLS]', 'An extra token without a patch of its own. Image models read the final answer from it.'],
  weights: ['Weights', 'The numbers learned in training. They stay fixed while you use the model.'],
};
export const term = (id, text = TERMS[id][0].toLowerCase()) => `<button type="button" class="term" data-term="${id}">${text}</button>`;

export function bindTerms() {
  const at = e => e.target.closest?.('.term');
  const show = b => { const r = b.getBoundingClientRect(), [name, what] = TERMS[b.dataset.term]; showTip({ clientX: r.left - 14, clientY: r.bottom - 8 }, `<b>${name}</b><br>${what}`); };
  addEventListener('pointerover', e => { const b = at(e); if (b) show(b); });
  addEventListener('pointerout', e => { if (at(e) && e.pointerType === 'mouse') hideTip(); });
  addEventListener('focusin', e => { const b = at(e); if (b) show(b); });
  addEventListener('focusout', e => { if (at(e)) hideTip(); });
  addEventListener('click', e => { const b = at(e); b ? show(b) : hideTip(); });
  addEventListener('scroll', hideTip, { passive: true });
  $('wordlist').innerHTML = Object.values(TERMS).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
