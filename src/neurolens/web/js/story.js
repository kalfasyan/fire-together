// The thread through the lesson: what the model is trying to do with this example, and what each
// chapter contributes to it. Numbers come from the example; nothing here is precomputed by hand.

import { esc, short, shown } from './views.js';

// Per bundled example: the question, why it is a puzzle, and the tokens that hold the clue.
const STORIES = {
  eiffel: { clue: [' E', 'iff', 'el', ' Tower'], name: 'Eiffel Tower', puzzle: 'You know the next word because “Eiffel Tower” makes you think of a city. But the model predicts from the last token, “of”, and “of” on its own says nothing about Paris. The clue must travel from “Eiffel Tower” to “of”.' },
  ioi: { clue: [' Mary'], name: 'Mary', puzzle: 'John gives the drink away, so Mary must get it. The model predicts from the last token, “to”. It has to find the two names in the sentence and choose the one who is not giving.' },
  count: { clue: [' six'], name: 'six', puzzle: 'You see the pattern at once: after six comes seven. The model predicts from the last comma, which has no number in it. It must look back to see how far the counting got.' },
  code: { clue: [' i'], name: 'i', puzzle: 'A programmer expects the loop variable inside print(…). The model predicts from the last bracket, so it must look back to find which name the loop uses.' },
};
const pct = v => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
const word = s => esc(shown(s).trim() || '␣');
const storyOf = id => STORIES[String(id).split('-').pop()];
const found = new WeakMap();

// The attention head through which the last token listens most to the clue.
function link(ex, story) {
  if (!story || ex.kind !== 'text') return null;
  if (!found.has(ex)) {
    const { L, H, T } = ex.dims, at = [...Array(T).keys()].filter(t => story.clue.includes(ex.tokens[t]));
    let best = { v: -1 };
    for (let l = 0; l < L; l++) for (let h = 0; h < H; h++) { const w = ex.attnRow(l, h, T - 1), v = at.reduce((a, t) => a + w[t], 0); if (v > best.v) best = { l, h, v }; }
    found.set(ex, at.length ? best : null);
  }
  return found.get(ex);
}

// What the introduction and conclusion need: the puzzle, the clue's tokens and the strongest real link.
export function storyOfExample({ ex, S }) {
  if (ex.kind !== 'text') return {};
  const story = storyOf(S.exId), T = ex.dims.T, best = link(ex, story);
  return { puzzle: story?.puzzle, clue: story ? [...Array(T).keys()].filter(t => story.clue.includes(ex.tokens[t])) : [], link: best ?? strongest(ex) };
}
// Without a story: the head through which the last token listens most to one other token (the first
// token is skipped, because idle heads rest there).
const anyLink = new WeakMap();
function strongest(ex) {
  if (!anyLink.has(ex)) {
    const { L, H, T } = ex.dims;
    let best = null;
    for (let l = 0; l < L; l++) for (let h = 0; h < H; h++) { const w = ex.attnRow(l, h, T - 1); for (let k = 1; k < T - 1; k++) if (w[k] > (best?.v ?? 0)) best = { l, h, v: w[k], k }; }
    anyLink.set(ex, best);
  }
  return anyLink.get(ex);
}

// What the current chapter adds to the story. `show` is a jump to the strongest link, if there is one.
export function chapterStory({ ex, S }, phase, l) {
  const { L, T } = ex.dims, text = ex.kind === 'text', last = text ? `“${word(ex.tokens[T - 1])}”` : '[CLS]', story = text ? storyOf(S.exId) : null, best = link(ex, story);
  const finals = ex.readout(L, text ? T - 1 : 0), answer = text ? word(finals[0][0]) : esc(short(finals[0][0]));
  if (phase === 'embed') return { text: text ? `At this point ${last} only says “I am this token, at position ${T}”. Nothing in its numbers ${story ? `comes from “${story.name}” yet` : 'comes from the other tokens yet'}.` : 'Every patch now has its numbers, but [CLS] has seen none of them yet.' };
  if (phase === 'attn') {
    if (!best) return { text: `This is how ${last} gets its clues: it listens to ${text ? 'earlier tokens' : 'the patches'}, again in every layer.` };
    const here = best.l === l && S.head === best.h && S.tok === T - 1;
    return { text: `${last} has to hear from “${story.name}”. ${here ? 'You are looking at' : 'It listens hardest in'} layer ${best.l}, head ${best.h}: ${pct(best.v)} of that head's attention goes there.`, show: here ? null : { ...best, tok: T - 1 } };
  }
  if (phase === 'mlp') return { text: story?.name === 'Eiffel Tower' ? 'Knowing that the Eiffel Tower is in Paris is something the model learned in training. Research on GPT models found that neurons in the middle layers play a key part in recalling such facts, while they process the subject (here “Eiffel Tower”).' : `The collected clues are now worked on by neurons, using what the model learned in training. The result stays with each ${text ? 'token' : 'patch'} until the next attention step.` };
  return { text: `All clues are in. Only now does the model answer: <b class="tk">${answer}</b>, with ${pct(finals[0][1])}.${finals[0][1] < 0.2 ? ' That looks low, but it is the highest of all options. Many other continuations are possible, and they share the rest.' : ''}` };
}
