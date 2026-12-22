# Editing the lesson

The page opens with a lesson in six chapters that animates the current example step by step: the question, input,
attention, neurons, the answer, and a conclusion that returns to the question.

| File | What it holds |
|:--|:--|
| `lessons.js` | the words: captions, idea boxes, common mistakes, expandable sections, quick checks |
| `scenes.js` | the pictures |
| `lesson.js` | plays them and keeps them in step |

All three are in `src/neurolens/web/js/`.

## Adding a step

Add a caption in `lessons.js` and a scene in `scenes.js`, at the same position in both. A step can also have:

- **`ask`**: a question the student answers before the picture plays
- **`knob`**: a slider that redraws the picture

The introduction and conclusion are not steps of the model, so they live in `S.guide`, not on the depth slider.

## Running all layers

The lesson can also run through every layer by itself (`app.tour` in `main.js`), with Slow, Fast, Pause and Continue. It
uses the short captions in `TOUR` and the speeds in `PACES`.

## Moving around

On a keyboard, ← and → move through the lesson. On a phone, swipe the picture.
