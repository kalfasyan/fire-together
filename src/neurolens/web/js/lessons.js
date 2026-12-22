// The words of the lesson: captions for each scene, idea boxes, optional depth and quick checks.
// `c` is the lesson context built in lesson.js (real numbers from the current example).

import { term } from './terms.js';

const n = v => v.toLocaleString();
const q = s => `<b class="tk">${s}</b>`;
const pct = v => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;

export const CHAPTERS = [
  { phase: 'intro', name: 'The question' },
  { phase: 'embed', name: 'Input becomes numbers' },
  { phase: 'attn', name: 'Attention shares information' },
  { phase: 'mlp', name: 'Neurons react' },
  { phase: 'output', name: 'The answer comes out' },
  { phase: 'wrap', name: 'Putting it together' },
];

// Each step: [takeaway, caption, extras]. Same order as SCENES.
// extras.ask: a prediction the student makes before the picture plays ({ q, a, ok, why }; ok -1 = no right answer).
// extras.before: the takeaway and caption shown until then, so the text does not give the answer away.
// extras.knob: a slider that redraws the picture ({ label, min, max, step, value, say }).
export const STEPS = {
  text: {
    intro: c => [
      ['What comes next?', 'You finish sentences like this all day, and so does the keyboard on your phone. Read it and pick the word you would write.', guess(c, 'Which one would you write?')],
      ['The model gives every word a chance', `${mine(c)}It never says only one word. It spreads 100% over all ${n(c.ex.dims.V)} tokens it knows.`],
      ['But it answers from one spot', c.puzzle ?? `The model predicts from the numbers of the last token, ${q(c.esc(c.tokens[c.tok]))}. Whatever it needs from the rest of the text must first travel there.`],
      ['The route we will follow', `First the input becomes numbers. Then ${c.ex.dims.L} layers repeat two moves: tokens share, then each one thinks alone. At the end, one answer.`],
    ],
    wrap: c => [
      ['The question, answered', c.link ? `${q(c.esc(c.tokens[c.tok]))} knew nothing about the rest at first. Attention brought the clue: in layer ${c.link.l}, head ${c.link.h} sends it ${pct(c.link.v)} of its attention. (One strong link among many. It shows where a head looks, not the whole reason.)` : 'The last token knew nothing about the rest at first. Attention brought the clues to it.'],
      [`One running total, ${2 * c.ex.dims.L} additions`, `This is the big idea. Nothing is replaced. Every step adds something to the numbers of ${q(c.esc(c.tokens[c.tok]))}${lateSteps(c)}. The bars show the real size of each addition.`],
      ['You can now explain the whole route', 'Share, think, add, repeat. Try to answer the questions below in your own words, then open them to compare.'],
    ],
    embed: c => [
      ['The text is cut into tokens', `A ${term('token')} is a word or a piece of a word. The model reads tokens, not letters.`],
      ['Every token has a number', `The model knows a fixed list of ${n(c.ex.dims.V)} tokens. Each one is replaced by its place in that list.`],
      ['The number picks a row of values', `${q(c.esc(c.tokens[c.tok]))} selects one row of ${c.ex.dims.D} learned numbers. This list is called a ${term('vector')}. It is what the token “means” to the model.`],
      ['Its position is added', 'Attention alone cannot tell word order. So a second learned list, one per position, is added on top.'],
    ],
    attn: c => [
      c.l ? [`Layer ${c.l} asks again`, `${q(c.esc(c.tokens[c.tok]))} already carries what earlier layers collected. Now it can ask a sharper question.`] : ['Each token starts out alone', `At this point ${q(c.esc(c.tokens[c.tok]))} must find out what the rest of the text says. ${term('attention', 'Attention')} is the only place where tokens can talk.`],
      ['Each token plays three roles', `The layer turns each token into three shorter lists. The ${term('query')}: what am I looking for? The ${term('key')}: what can I be found by? The ${term('value')}: what do I hand over?`],
      ['A query is compared with every key', `Like a search: your question is checked against the label of every folder. A close match gives a high ${term('score')}. Later tokens are not searched, because the model must guess them.`, whoWins(c)],
      ['Good matches get a bigger share', `${term('softmax', 'Softmax')} turns the scores into percentages that add up to 100%. ${c.best === c.tok ? `In the model, ${q(c.esc(c.tokens[c.tok]))} looks mostly at itself` : `In the model, ${q(c.esc(c.tokens[c.best]))} gets the most`}: ${pct(c.weights[c.best])}. Drag the slider to make the choice softer or stricter.`, {
        knob: { label: 'How strict is the choice?', min: 0, max: 3, step: 0.25, value: 1, say: v => (v === 0 ? 'Scores are ignored: everyone gets the same share.' : v === 1 ? 'What the model really does.' : v < 1 ? 'Softer: weak matches still get a share.' : 'Stricter: the best match takes almost everything.') },
      }],
      ['Information flows along the lines', `Each token hands over its ${term('value')}. A thick line lets more of it through. The query and key only decided how much.`],
      ['The result is added, not swapped', 'The token keeps what it already knew. Attention adds the new information to it, number by number.'],
    ],
    mlp: c => [
      ['Now each token works on its own', `The numbers of ${q(c.esc(c.tokens[c.tok]))} go to ${n(c.ex.dims.F)} ${term('neuron', 'neurons')}. Each neuron checks for one pattern in them.`],
      NEURON,
      ['Most neurons stay quiet', 'Dark squares did not find their pattern. Bright squares did: we say they fire.', howMany(c)],
      ['A firing neuron pushes toward certain words', 'Each neuron has its own fixed push. The harder it fires, the stronger the push. Some lists look meaningful, many look random.'],
      ['All pushes are added to the token', l0(c)],
    ],
    output: c => [
      [`${c.ex.dims.L} layers refine the guess`, `The model answers once, after the last layer. The dashed bars are our own ${term('lens', 'peeks')}: what it would say if we cut it off early. Early layers mostly know the last word, so they suggest common followers.`],
      ['The final numbers meet every word', `The vector of ${q(c.esc(c.tokens[c.tok]))} is compared with all ${n(c.ex.dims.V)} tokens in the list. A better match gives a higher score.`],
      ['Scores become probabilities', `The scores are turned into percentages that add up to 100%. The winner is ${q(c.esc(c.finals[0][0]))} with ${pct(c.finals[0][1])}.`],
      ['One word at a time', 'To write more, the chosen token joins the text and the whole model runs again. That loop is how a chatbot writes.'],
    ],
  },
  vision: {
    intro: c => [
      ['What is in this picture?', 'You see it at once. The model has to choose one name from a fixed list. Pick the one you would choose.', guess(c, 'Which name fits best?')],
      ['The model gives every name a chance', `${mine(c)}It never says only one name. It spreads 100% over all ${n(c.ex.dims.V)} names it knows.`],
      ['But it answers from one empty spot', `The answer is read from one extra token, ${term('cls', '[CLS]')}. At the start it holds nothing about the image. Everything it needs must travel there from the patches.`],
      ['The route we will follow', `First the image becomes numbers. Then ${c.ex.dims.L} layers repeat two moves: patches share, then each one thinks alone. At the end, one answer.`],
    ],
    wrap: c => [
      ['The question, answered', `[CLS] started empty. Layer after layer, attention brought it information from the patches. The bright patches got the most attention in layer ${c.sharpest.l}. (This shows where the model looks, not the whole reason.)`],
      [`One running total, ${2 * c.ex.dims.L} additions`, `This is the big idea. Nothing is replaced. Every step adds something to the numbers of [CLS]${lateSteps(c)}. The bars show the real size of each addition.`],
      ['You can now explain the whole route', 'Share, think, add, repeat. Try to answer the questions below in your own words, then open them to compare.'],
    ],
    embed: c => [
      ['The image is cut into patches', `The model does not see a picture. It sees ${c.g * c.g} small squares, and treats each one like a word in a sentence.`],
      [`One patch is ${c.P} × ${c.P} pixels`, 'Up close, a patch is a small grid of coloured dots. On its own it is hard to recognise.'],
      ['Each pixel is three numbers', 'Red, green and blue brightness. To a computer, the patch is three grids of numbers.'],
      ['The grids become one long row', 'The numbers are laid end to end, row after row. Nothing is lost; only the shape changes.'],
      [`${c.ex.dims.D} filters each give a score`, `A filter is a small learned pattern. The patch is multiplied by it and summed to one score. These ${c.narrow ? 3 : 5} reacted most to our patch.`],
      ['Its position is added', 'The scores say what the patch looks like, not where it sits. So a learned list for that place is added.'],
    ],
    attn: c => [
      c.l ? [`Layer ${c.l} asks again`, `${c.who} already carries what earlier layers collected. Now it can ask a sharper question.`] : ['Each patch starts out alone', `${c.tok ? 'The yellow patch knows' : '[CLS] is an extra token that collects the answer. It knows'} nothing about the rest of the image yet. ${term('attention', 'Attention')} is the only place where patches can talk.`],
      ['Each token plays three roles', `The layer turns each token into three shorter lists. The ${term('query')}: what am I looking for? The ${term('key')}: what can I be found by? The ${term('value')}: what do I hand over?`],
      ['A query is compared with every key', `Like a search: the question of ${c.tok ? 'our patch' : '[CLS]'} is checked against the label of every patch. A close match gives a high ${term('score')}.`],
      ['Good matches get a bigger share', `${term('softmax', 'Softmax')} turns the scores into percentages that add up to 100%. ${spreadOut(c)} Drag the slider to see where the same token looks in other layers.`, {
        knob: { label: 'Layer', min: 0, max: c.ex.dims.L - 1, step: 1, value: c.l, say: v => { const w = c.ex.attnRow(v, c.head, c.tok); let b = 0; for (let k = 1; k < w.length; k++) b = Math.max(b, w[k]); return `Layer ${v}: the top patch gets ${pct(b)}.`; } },
      }],
      ['Information flows along the lines', `Each patch hands over its ${term('value')}. A thick line lets more of it through. The query and key only decided how much.`],
      ['The result is added, not swapped', 'The token keeps what it already knew. Attention adds the new information to it, number by number.'],
    ],
    mlp: c => [
      ['Now each token works on its own', `The numbers of ${c.who} go to ${n(c.ex.dims.F)} neurons. Each neuron checks for one pattern in them.`],
      NEURON,
      ['Most neurons stay quiet', 'Dark squares did not find their pattern. Bright squares did: we say they fire.', howMany(c)],
      ['A firing neuron pushes toward certain classes', 'Each neuron has its own fixed push. The harder it fires, the stronger the push. Some lists look meaningful, many look random.'],
      ['All pushes are added to the token', l0(c)],
    ],
    output: c => [
      [`${c.ex.dims.L} layers refine the guess`, `The model answers once, after the last layer. The dashed bars are our own ${term('lens', 'peeks')} at ${term('cls', '[CLS]')}: what it would say if we cut it off early.`],
      ['The final numbers meet every class', `Only [CLS] is read. Its vector is compared with all ${n(c.ex.dims.V)} classes the model knows. A better match gives a higher score.`],
      ['Scores become probabilities', `The scores are turned into percentages that add up to 100%. The winner is ${q(c.esc(c.finals[0][0]))} with ${pct(c.finals[0][1])}.`],
      ['That is the answer', 'The model can only choose from its list of classes. Show it something else and it still picks the closest one.'],
    ],
  },
};
// Said only when it is true: the three largest additions all fall in the last two layers.
function lateSteps(c) {
  const { L } = c.ex.dims, { attn_out: a, mlp_out: m } = c.ex.norms;
  const adds = Array.from({ length: 2 * L }, (_, i) => (i % 2 ? m : a)[i >> 1][c.tok]);
  const top = [...adds.keys()].sort((x, y) => adds[y] - adds[x]).slice(0, 3);
  return L > 3 && top.every(i => i >= 2 * L - 4) ? ', and here the last few add the most' : '';
}
// Captions while the layers run: two short sentences that say what is new in this layer.
export const TOUR = {
  attn: c => [
    `Layer ${c.l}: ${c.text ? 'tokens' : 'patches'} share`,
    c.text
      ? c.best === c.tok ? `${q(c.esc(c.tokens[c.tok]))} looks mostly at itself here (${pct(c.weights[c.best])}, ${c.headName.toLowerCase()}).`
        : `${q(c.esc(c.tokens[c.tok]))} listens most to ${q(c.esc(c.tokens[c.best]))}${c.best === 0 ? ', the first token' : ''} (${pct(c.weights[c.best])}, ${c.headName.toLowerCase()}).`
      : `Bright patches get the most attention from ${c.tok ? 'the yellow patch' : '[CLS]'}. The top one gets ${pct(c.weights[c.best])}.`,
  ],
  mlp: c => [
    `Layer ${c.l}: neurons react`,
    `${n(c.acts.filter(v => v > c.thr).length)} of ${n(c.acts.length)} neurons fire. If the model stopped here, its guess would ${c.peek === c.peekBefore ? 'still ' : ''}be ${q(c.esc(c.peek))}.`,
  ],
};
// One neuron, with a slider for how well the pattern matches.
const NEURON = ['A neuron is a pattern check', 'It multiplies each number by its own learned number and adds everything up. A high total means “my pattern is here”. Then a bend lets high totals through and holds low ones near zero.', {
  knob: { label: 'How well does the pattern match?', min: -3, max: 3, step: 0.1, value: 1.5, say: v => (v > 0.5 ? 'A match: the neuron fires.' : v > -0.05 ? 'A weak match: hardly any output.' : 'No match: the output stays close to zero.') },
}];
// Predictions. Options and right answers come from the numbers of the example.
function guess(c, question) {
  const a = c.finals.slice(0, 3).map(f => f[0]).sort();
  return new Set(a).size < 3 ? {} : { ask: { q: question, a: a.map(c.esc), ok: -1, id: 'guess' } };
}
function mine(c) {
  if (!c.guessed) return '';
  const hit = c.finals.find(f => c.esc(f[0]) === c.guessed);
  return hit ? `You chose ${q(c.guessed)}. The model gives it ${pct(hit[1])}${hit === c.finals[0] ? ', its top choice' : ''}. ` : '';
}
function whoWins(c) {
  const seen = new Set(), top = c.matches.filter(m => !seen.has(c.tokens[m.k]) && seen.add(c.tokens[m.k])).slice(0, 3);
  if (top.length < 3) return {};
  const best = top[0], a = [...top].sort((x, y) => x.k - y.k), name = q(c.esc(c.tokens[best.k]));
  return {
    before: ['A query is compared with every key', `Like a search: your question is checked against the label of every folder. A close match gives a high ${term('score')}.`],
    ask: { q: `Which token will match ${q(c.esc(c.tokens[c.tok]))} best?`, a: a.map(m => c.esc(c.tokens[m.k])), ok: a.indexOf(best), why: best.k === 0 ? `It is ${name}, the first token. It is often a resting place for heads that find nothing useful.` : best.k === c.tok ? `It is ${name} itself. A token may also look at itself.` : `This head finds ${name} the best match.` },
  };
}
function howMany(c) {
  const f = c.acts.filter(v => v > c.thr).length, u = f / c.acts.length;
  return {
    before: ['How many neurons will fire?', `All ${n(c.acts.length)} neurons check ${c.text ? 'this token' : c.who} at the same moment. Bright squares will be the ones that fire.`],
    ask: { q: 'Make a guess first:', a: ['Almost all', 'About half', 'Only a small part'], ok: u > 0.75 ? 0 : u > 0.25 ? 1 : 2, why: `${n(f)} of ${n(c.acts.length)} fire here. That is ${pct(u)}.` },
  };
}
// Say plainly when attention is close to even, and where it is sharpest.
function spreadOut(c) {
  const share = pct(c.weights[c.best]), even = 1 / c.weights.length;
  if (c.weights[c.best] > 5 * even) return `The brightest patch got ${share}; an even split would give each ${pct(even)}.`;
  return `Here they are almost even: the top patch gets ${share}, an even split is ${pct(even)}.${c.sharpest.l === c.l ? '' : ` It is sharpest in layer ${c.sharpest.l} (${pct(c.sharpest.v)}).`}`;
}
function l0(c) {
  const { L } = c.ex.dims;
  return c.l < L - 1 ? `That completes layer ${c.l}. Layer ${c.l + 1} repeats the same two steps with its own learned numbers.` : 'That completes the last layer. The numbers are now ready to be turned into an answer.';
}

// Idea boxes: one picture-sized thought each, always visible.
const MEETING = ['Think of a meeting', 'Everyone keeps a notepad. First they listen to each other (attention). Then each person thinks alone (neurons) and adds to the notepad. They repeat this many times. At the end, one person reads out the answer. (An analogy: the notepads are really lists of numbers.)'];
export const IDEAS = {
  text: {
    intro: MEETING,
    wrap: ['The one thing to remember', 'Tokens listen, then think, and write every result on the same notepad. The answer is read from the last notepad, once.'],
    embed: ['Similar words, similar numbers', 'Think of each vector as a place on a map. Training moves tokens that are used alike, such as “cat” and “dog”, close together. (The real map has hundreds of directions, not two.)'],
    attn: ['Attention is a search inside the sentence', 'Picture a filing cabinet. The query is the question you bring. The key is the label on each folder. The value is what is inside. You read most from the folders whose labels match, and a little from the rest. (An analogy: the real query and key are lists of numbers.)'],
    mlp: ['Attention gathers, neurons digest', 'Attention moves information between tokens. The neurons then work on each token separately, and add what they learned in training. Many facts seem to be stored in this step.'],
    output: ['It is always a guess about the next token', 'The model does not look the answer up. It scores every possible next token. What we read as knowledge is the habit of giving the right one a high score.'],
  },
  vision: {
    intro: MEETING,
    wrap: ['The one thing to remember', 'Patches listen, then think, and write every result on the same notepad. The answer is read from the notepad of [CLS], once.'],
    embed: ['An image is a sentence made of patches', 'After this step the model handles patches exactly as a language model handles words. That is why the rest of the diagram is the same for text and images.'],
    attn: ['Patches can look anywhere at once', 'An ear patch can use an eye patch on the other side of the image, already in layer 0. Older image networks had to pass information along, neighbour by neighbour.'],
    mlp: ['Attention gathers, neurons digest', 'Attention moves information between patches. The neurons then work on each patch separately, and turn “fur here, ear there” into something more useful.'],
    output: ['[CLS] is the note-taker', '[CLS] contains no image content at the start. In every layer it collects from the patches through attention. At the end only its notes are read.'],
  },
};

// The wrong picture beside the right one.
export const MISTAKES = {
  embed: ['The model looks up what the word means.', 'It picks a row of learned numbers. Meaning only shows in how rows relate to each other.'],
  attn: ['Tokens move or swap places.', 'Every token stays where it is. Copies of information travel and are added.'],
  mlp: ['One neuron holds one idea.', 'Most neurons react to several things, and most ideas use many neurons.'],
};

// Answers the most common misreading of the peeks.
export const ONCE = '<p>No. As in a feed-forward CNN, the model answers only once, at the end. The guesses per layer are made by us: we take the unfinished numbers and run the final step on them early. It is like attaching the last classifier of a CNN to one of its middle layers.</p><p>This works here because every layer adds to the same running total, so the numbers keep the same size and roughly the same meaning throughout.</p>';

// Optional depth, closed by default: [question, answer html].
const ADD = ['Why add instead of replace?', c => `<p>The running total is called the <b>residual stream</b>. It is the line through the model diagram. Every block reads from it and adds to it.</p><p>Nothing has to be passed on by hand, so early information can survive to the end. It also makes deep models much easier to train.</p>`];
export const MORE = {
  embed: [
    ['Who chose these numbers?', c => `<p>Nobody. They started random. During training the model made guesses on huge amounts of ${c.text ? 'text' : 'labelled images'}, and each mistake nudged every number a little. What you see is the result.</p>`],
    ['What does a single number in the vector mean?', () => '<p>Usually nothing on its own. Meaning sits in combinations of numbers, as a direction. That is why we draw the whole row, not one cell.</p>'],
    ['Show me the math', c => (c.text ? '<p class="math"><b>input</b> = table[<i class="y">token number</i>] + positions[<i class="y">place</i>]</p>' : `<p class="math"><i class="r">score</i> = <b>pixels</b> · <i class="c">filter</i> + offset</p><p>Multiply each of the ${3 * c.P ** 2} pixel values by the matching filter value, then add everything up. Pixels are first rescaled to a standard range. The filter pictures above are the real weights; grey means zero.</p><p class="math"><b>input</b> = scores + positions[<i class="y">place</i>]</p>`)],
  ],
  attn: [
    [`Why are there several heads?`, c => `<p>This layer runs ${c.ex.dims.H} attention patterns side by side, called <b>heads</b>. Each can look for something different, such as the previous word or the matching noun. Their results are joined and mixed.</p><p>The picture shows ${c.headName.toLowerCase()}. Pick another one further down, under “Explore the real numbers”, and the animation follows.</p>`],
    ['Why does one token often take most of the attention?', c => (c.text ? '<p>In GPT-2 the first token is often the brightest, whatever it says. Heads that find nothing useful need somewhere to look, because the shares must add up to 100%. The first token becomes a resting place. Researchers call it an <b>attention sink</b>.</p>' : '<p>Sometimes a plain background patch is very bright. The shares must add up to 100%, so some attention can land on patches that carry little image detail. A bright patch is where the model looks, not proof of why it decided.</p>')],
    ADD,
    ['Show me the math', c => `<p class="math"><b>attention</b> = softmax( <i class="y">Q</i> · <i class="c">K</i> / √${c.ex.dims.D / c.ex.dims.H} ) · <i class="r">V</i></p><p><i class="y">Q</i> queries, <i class="c">K</i> keys, <i class="r">V</i> values. Each is the token's vector times a learned matrix. <b>Softmax</b> turns scores into shares that add up to 1. Dividing by √${c.ex.dims.D / c.ex.dims.H} (the size of one head) keeps the scores in a workable range.</p><p>Before each block the numbers are also rescaled to a standard size (<b>layer normalisation</b>). The diagram leaves this out.</p>`],
  ],
  mlp: [
    ['What is a neuron, exactly?', c => `<p>One weighted sum. It multiplies the token's ${c.ex.dims.D} numbers by its own ${c.ex.dims.D} learned weights, adds them up, and passes the total through a bend that flattens negative results to about zero.</p><svg class="gelu" viewBox="0 0 220 110" role="img" aria-label="The GELU curve: flat near zero for negative totals, then rising"><path d="M10 80H210M110 10V100" stroke="var(--line)"/><path d="${gelu()}" fill="none" stroke="var(--c4)" stroke-width="3"/><text x="14" y="98">negative: quiet</text><text x="126" y="98">positive: fires</text></svg>`],
    ['Do neurons store facts?', () => '<p>Partly, it seems. <a href="https://arxiv.org/abs/2202.05262" target="_blank" rel="noopener">Meng et al. (2022)</a> found that MLP blocks in the middle layers of GPT models are decisive when a fact is recalled, at the moment the subject is processed. By editing those weights they could change single facts.</p>'],
    ['Why is the bend needed?', () => '<p>Without it, all layers would collapse into one single multiplication, however many you stack. The bend lets the model say “only if”, and that makes depth useful.</p>'],
    ['Does one neuron stand for one idea?', () => '<p>Rarely. Most neurons react to several unrelated things, and most ideas are spread over many neurons. Pin a neuron below to see where it fires, but be careful with naming it.</p>'],
    ADD,
    ['Show me the math', c => `<p class="math"><i class="r">activation</i> = GELU( <b>token</b> · <i class="c">W<sub>in</sub></i> + b )<br><b>added</b> = <i class="r">activation</i> · <i class="y">W<sub>out</sub></i> + b</p><p><i class="c">W<sub>in</sub></i> holds the patterns: ${c.ex.dims.D} × ${n(c.ex.dims.F)} numbers. <i class="y">W<sub>out</sub></i> holds the pushes: ${n(c.ex.dims.F)} × ${c.ex.dims.D}. Together that is ${((2 * c.ex.dims.D * c.ex.dims.F) / 1e6).toFixed(1)} million weights per layer.</p>`],
  ],
  output: [
    ['Why is “the” so likely in early peeks, and the final answer often less sure?', c => (c.text ? '<p>After a word like “of”, “the” is a very common next word. In the first layers the last token holds little besides its own identity, so a common follower is a natural guess.</p><p>Later layers bring in the rest of the sentence. Now several specific answers are possible, and the percentage is shared among them. A high percentage means sure, not right: the early “the” was surer, and did not answer the question.</p>' : '<p>Early on, [CLS] has collected little, so the peek is close to a random pick with a tiny percentage. The right kind of answer appears once enough has been collected.</p>')],
    ['How reliable are the peeks?', () => '<p>They are a rough tool, known as the <b>logit lens</b>. Middle layers were never trained to be read this way, so odd words can show up. Researchers call the method useful but often brittle, and have built a trained version, the <a href="https://arxiv.org/abs/2303.08112" target="_blank" rel="noopener">tuned lens</a>.</p>'],
    ['Why can it be confidently wrong?', c => `<p>The percentages must add up to 100%, so something always wins, even when nothing fits. ${c.text ? 'The model was trained to continue text in a likely way, not to check facts.' : (c.ex.model === 'deit-tiny' ? 'Try the Rocket example: this small model calls it a crane.' : 'A photo of something outside its list still gets one of the listed names.')}</p>`],
    ['Show me the math', () => '<p class="math"><i class="c">scores</i> = normalise(<b>final vector</b>) · <i class="y">word vectors</i><br><i class="r">probability</i> = softmax(<i class="c">scores</i>)</p><p>For an image model the word vectors are class vectors. In GPT-2 they are the same table that turned tokens into numbers at the start.</p>'],
  ],
};
function gelu() {
  let d = '';
  for (let i = 0; i <= 50; i++) { // tanh approximation, as GPT-2 uses
    const x = -3 + (i * 6) / 50, y = 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));
    d += `${i ? 'L' : 'M'}${(110 + x * 32).toFixed(1)} ${(80 - y * 23).toFixed(1)}`;
  }
  return d;
}

// Quick checks: question, options, index of the right one, why.
export const CHECKS = {
  embed: c => ({ q: c.text ? 'The same word appears twice in a sentence. Are its two input vectors identical?' : 'Two patches of plain blue sky look identical. Are their input vectors identical?', a: ['Yes', 'No'], ok: 1, why: 'The “what it is” part is the same, but the position part differs. So the sums differ.' }),
  attn: c => (c.text ? { q: 'Can the first token use information from the last one?', a: ['Yes', 'No'], ok: 1, why: 'In GPT-2, tokens only look back. The first token can look only at itself.' } : { q: 'Can a patch in one corner use information from the opposite corner in layer 0?', a: ['Yes', 'No'], ok: 0, why: 'Every patch can look at every other patch, at any distance, from the first layer on.' }),
  mlp: () => ({ q: 'Does information move between tokens in this step?', a: ['Yes', 'No'], ok: 1, why: 'Each token is processed separately. Only attention moves information between tokens.' }),
  output: c => ({ q: c.text ? 'The model writes ten more tokens. How many times does it run?' : 'You show the model a photo of something that is not in its list. What happens?', a: c.text ? ['Once', 'Ten times'] : ['It says “unknown”', 'It picks a listed class'], ok: 1, why: c.text ? 'Each run gives one token. The text grows by one and the model runs again.' : 'The percentages are shared among known classes only, so one of them must win.' }),
};

// The roadmap: questions raised in the introduction and answered in the conclusion.
export const RECAP = {
  text: [
    ['How does text become numbers?', 'Text is cut into tokens. Each token picks its own row of learned numbers, and its position is added.'],
    ['How does the last token learn about the others?', 'Through attention. Its query is compared with the keys of earlier tokens, and good matches hand over more of their value.'],
    ['What do the neurons do?', 'They work on each token alone. A neuron that finds its pattern fires and adds its own push.'],
    ['Where does the answer come from?', 'The final numbers of the last token are compared with every token in the list. The scores become percentages.'],
  ],
  vision: [
    ['How does an image become numbers?', 'The image is cut into patches. Learned filters turn each patch into a row of scores, and its position is added.'],
    ['How does [CLS] learn about the image?', 'Through attention. Its query is compared with the keys of all patches, and good matches hand over more of their value.'],
    ['What do the neurons do?', 'They work on each patch alone. A neuron that finds its pattern fires and adds its own push.'],
    ['Where does the answer come from?', 'The final numbers of [CLS] are compared with every class in the list. The scores become percentages.'],
  ],
};
export const NEXT = {
  text: '<p>A chatbot runs this same loop with a larger model and more training. An image model uses the same layers; only the first and last step differ.</p>',
  vision: '<p>A language model uses the same layers on words; only the first and last step differ. There, tokens may only look back.</p>',
};
