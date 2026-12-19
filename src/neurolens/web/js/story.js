// The thread through the lesson: what the model is trying to do with this example, and what each
// chapter contributes to it. Numbers come from the example; nothing here is precomputed by hand.

import { $, esc, short, shown } from './views.js';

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

export function renderStory({ ex, S }) {
  const box = $('story'), { L, T, V } = ex.dims, text = ex.kind === 'text', story = text ? storyOf(S.exId) : null, finals = ex.readout(L, text ? T - 1 : 0);
  const name = s => (text ? word(s) : esc(short(s))), rest = 1 - finals.slice(0, 3).reduce((a, [, v]) => a + v, 0);
  const bars = [...finals.slice(0, 3).map(([s, v]) => [name(s), v]), [`all ${(V - 3).toLocaleString()} others`, rest]];
  box.innerHTML = `<div>
      <h2>${text ? 'The task: what comes next?' : 'The task: what is in this picture?'}</h2>
      ${text ? `<p class="sentence">${esc(ex.tokens.slice(-28).join(''))}<span class="blank" aria-label="blank"></span></p>` : ''}
      <p>${text ? (story?.puzzle ?? `GPT-2 has one job: predict the next token. It does so from the numbers of the last token, “${word(ex.tokens[T - 1])}”. Whatever it needs from the rest of the text must first travel there.`) : `The model must choose one of ${V.toLocaleString()} labels. It reads its answer from one extra token, [CLS], which starts without any image content. Everything it needs must first travel there from the patches.`}</p>
    </div>
    <div><b>The model's answer</b><p class="note">Given once, at the very end. The lesson shows how it gets there.</p>
      <div class="bars">${bars.map(([s, v], i) => `<div class="bar"><span>${s}</span><b class="${i ? '' : 'top'}" style="width:${Math.max(1, v * 100)}%"></b><em>${pct(v)}</em></div>`).join('')}</div></div>`;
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
