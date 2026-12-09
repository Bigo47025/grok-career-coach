// Model list, token estimates and cost math. Prices are USD per 1M tokens from docs.x.ai/docs/models (Dec 2026).
export const MODELS = [
  { id: 'grok-4.3', label: 'grok-4.3 (cheapest, default)', input: 1.25, output: 2.5 },
  { id: 'grok-4.20-0309-non-reasoning', label: 'grok-4.20 non-reasoning (fast)', input: 1.25, output: 2.5 },
  { id: 'grok-4.7', label: 'grok-4.7 (most capable)', input: 2.0, output: 6.0 },
];
export const DEFAULT_MODEL = MODELS[0].id;
export const modelById = id => MODELS.find(m => m.id === id) || MODELS[0];

// Rough rule of thumb for English: ~4 characters per token. Good enough for a "before you send" estimate.
export const estimateTokens = text => Math.ceil(String(text || '').length / 4);

// Expected output size per task (answer plus typical reasoning tokens), used only for the estimate shown before sending.
export function expectedOutputTokens(task, opts = {}) {
  switch (task) {
    case 'match': return 1200; // measured live: ~600 answer + ~600 reasoning tokens on grok-4.3
    case 'bullets': return 400 + 150 * Math.max(1, opts.bullets || 1);
    case 'cover': return 1000;
    case 'interview': return 350 * (opts.count || 6);
    case 'verify': return 200 + 100 * Math.max(1, opts.claims || 1); // short verdicts, plus a cushion for reasoning
    default: return 800;
  }
}
export function estimateCost(modelId, inputTokens, outputTokens) {
  const m = modelById(modelId);
  return (inputTokens * m.input + outputTokens * m.output) / 1e6;
}
// Fold an optional claim-check call into the pre-send estimate. extraUsd is the added cost either way.
export function combineEstimate(modelId, mainIn, mainOut, extraIn, extraOut, includeExtra) {
  const inTok = mainIn + (includeExtra ? extraIn : 0);
  const outTok = mainOut + (includeExtra ? extraOut : 0);
  return { inTok, outTok, usd: estimateCost(modelId, inTok, outTok), extraUsd: estimateCost(modelId, extraIn, extraOut), verify: !!includeExtra };
}
// The Responses API reports cost in "ticks": 1 USD = 10,000,000,000 ticks.
export const ticksToUsd = ticks => (Number(ticks) || 0) / 1e10;
export function formatUsd(v) {
  if (!isFinite(v)) return '$?';
  if (v < 0.001) return '<$0.001';
  if (v < 0.1) return '$' + v.toFixed(3);
  return '$' + v.toFixed(2);
}
