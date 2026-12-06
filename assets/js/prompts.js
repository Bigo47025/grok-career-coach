// Builds requests for the xAI Responses API (POST https://api.x.ai/v1/responses) from the templates in /prompts.
export const TASKS = {
  match: { template: 'match.md', schema: 'match.json', schemaName: 'match_analysis' },
  bullets: { template: 'bullets.md', schema: 'bullets.json', schemaName: 'tailored_bullets' },
  cover: { template: 'cover-letter.md', schema: null },
  interview: { template: 'interview.md', schema: 'interview.json', schemaName: 'interview_prep' },
  verify: { template: 'verify.md', schema: 'verify.json', schemaName: 'claim_check' },
};
export const TONES = {
  confident: 'confident and direct, warm but not salesy',
  friendly: 'friendly and conversational, still professional',
  formal: 'formal and polished',
  concise: 'very concise and to the point',
};
export const LIMITS = { job: 12000, resume: 16000 };

// {{name}} placeholders; unknown placeholders become empty. Input text is clipped and its "<<<"/">>>" fences neutralised
// so pasted content cannot break out of the data block it sits in.
export const clean = (s, max) => String(s || '').replace(/<<<|>>>/g, '"""').replace(/\r\n?/g, '\n').trim().slice(0, max);
export function fillTemplate(tpl, vars) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])));
}
export function bulletsBlock(bullets) {
  return bullets.map(b => `${b.id}: ${clean(b.text, 600)}`).join('\n');
}
export function claimsBlock(claims) {
  return (claims || []).map(c => `${c.id}: ${clean(c.text, 800)}`).join('\n');
}
// Stand-in claims used only to size the pre-send estimate. Bullets use the real lines.
export function previewClaims(task, realBullets = []) {
  if (task === 'bullets') return realBullets.map(b => ({ id: b.id, text: b.text || '' }));
  if (task === 'match') return [
    { id: 'summary', text: 'A two sentence recruiter summary of the match. '.repeat(8) },
    { id: 'strength-0', text: 'A strength that quotes a resume result.' },
    { id: 'strength-1', text: 'A strength that quotes a resume result.' },
    { id: 'strength-2', text: 'A strength that quotes a resume result.' },
  ];
  if (task === 'cover') return [0, 1, 2, 3].map(i => ({ id: 'p' + i, text: 'A short cover letter paragraph using only resume facts. '.repeat(6) }));
  return [];
}
// templates: { 'system.md': '...', 'match.md': '...' }  schemas: { 'match.json': {...} }
export function buildRequest(task, { templates, schemas, job, resume, bullets = [], claims = [], tone = 'confident', extra = '', count = 6, model, stream = true }) {
  const t = TASKS[task];
  if (!t) throw new Error('Unknown task ' + task);
  if (!templates['system.md'] || !templates[t.template]) throw new Error('Prompt templates not loaded');
  const user = fillTemplate(templates[t.template], {
    job: clean(job, LIMITS.job),
    resume: clean(resume, LIMITS.resume),
    bullets: bulletsBlock(bullets),
    claims: claimsBlock(claims),
    tone: TONES[tone] || TONES.confident,
    extra: extra ? `- Also: ${clean(extra, 300)}` : '',
    count: Math.max(3, Math.min(10, count | 0 || 6)),
  });
  const body = {
    model,
    input: [
      { role: 'system', content: templates['system.md'].trim() },
      { role: 'user', content: user.trim() },
    ],
    stream,
    store: false,
    temperature: task === 'cover' ? 0.7 : task === 'verify' ? 0 : 0.3,
  };
  if (t.schema) {
    if (!schemas[t.schema]) throw new Error('Schema not loaded: ' + t.schema);
    body.text = { format: { type: 'json_schema', name: t.schemaName, schema: schemas[t.schema] } };
  }
  return body;
}
export const requestChars = body => body.input.reduce((n, m) => n + m.content.length, 0) + (body.text ? JSON.stringify(body.text).length : 0);
