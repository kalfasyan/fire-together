# Reading the numbers

Every value on the page comes from a real forward pass. A few of them need a word of explanation.

- **MLP neurons**: activations after the GELU, one square per neuron. GELU rarely gives exact zeros, so "firing" means
  above a threshold that you set. This is the honest view of sparsity.
- **Residual stream**: the running total that every block adds to. Colour is scaled to the bulk of the values, so the
  few huge "massive activation" dimensions saturate.
- **Logit lens** ("our peek"): the residual stream after each layer, passed through the final LayerNorm and the output
  projection. The model itself answers only once, at the end.
- **Pinned neuron outputs**: the neuron's write direction times the final LayerNorm gain, projected onto the outputs.
  This is direct logit attribution, and it ignores the normalisation.

## Precision

Activations are stored as float16 and attention as 8-bit probabilities, to keep downloads small. Images keep the average
attention over heads plus each head's [CLS] row, instead of every head's 197×197 matrix.

CI compares the NumPy forward pass with Hugging Face `transformers` on the real weights
([`test_parity.py`](../tests/test_parity.py)).
