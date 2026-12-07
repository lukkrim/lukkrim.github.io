// research.js — the clickable 2×2 ablation grid in the research window.
import { $, $$ } from '../lib/dom.js';

const abText = {
  base: '<b>Baseline:</b> standard pretraining on the BabyLM budget. Every other cell is compared against this.',
  rw: '<b>Reweight only:</b> examples get dynamic weights based on their loss, so the model spends its limited data where it learns the most.',
  dist: '<b>Distill only:</b> the model also learns from an exponential-moving-average copy of itself, a teacher that comes for free.',
  both: '<b>Combined ✦:</b> EMA self-distillation + loss-based reweighting together. The model sharpens its own learning signal with no external teacher and no extra data.',
};

export function initResearch() {
  const abDesc = $('#ab-desc');
  $$('.ab-cell').forEach((b) => b.addEventListener('click', () => {
    $$('.ab-cell').forEach((x) => x.classList.toggle('is-active', x === b));
    abDesc.innerHTML = abText[b.dataset.k];
  }));
  abDesc.innerHTML = abText.base;
}
