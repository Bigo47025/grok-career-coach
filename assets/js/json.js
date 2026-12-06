// Parsing and validation for the model's structured output.

// Full parse that tolerates code fences or stray text around the JSON object.
export function parseJSONLoose(text) {
  const s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch {}
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch {} }
  throw new Error('The reply was not valid JSON');
}

// Best-effort parse of an incomplete JSON prefix (while streaming): closes open strings, arrays and objects.
export function parsePartialJSON(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  if (start === -1) return null;
  const stack = []; let inStr = false, esc = false, lastSafe = -1, out = '';
  const body = s.slice(start);
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (inStr) {
      if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') { stack.pop(); if (!stack.length) { lastSafe = i; break; } }
  }
  if (lastSafe !== -1) { try { return JSON.parse(body.slice(0, lastSafe + 1)); } catch { return null; } }
  // Try progressively shorter prefixes until one can be closed into valid JSON.
  for (let cut = body.length; cut > 0 && body.length - cut < 400; cut--) {
    out = closeJSON(body.slice(0, cut));
    if (out != null) { try { return JSON.parse(out); } catch {} }
  }
  return null;
}
function closeJSON(prefix) {
  const stack = []; let inStr = false, esc = false;
  for (const c of prefix) {
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') stack.push('}'); else if (c === '[') stack.push(']'); else if (c === '}' || c === ']') stack.pop();
  }
  let p = prefix;
  if (esc) p = p.slice(0, -1);
  if (inStr) p += '"';
  p = p.replace(/[,:]\s*$/, '');
  return p + stack.reverse().join('');
}

const str = (v, max = 2000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).trim().slice(0, max);
const arr = v => (Array.isArray(v) ? v : []);

export function validateMatch(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['Not an object'], value: null };
  let score = Number(raw.score);
  if (!isFinite(score)) { errors.push('score missing'); score = 0; }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const value = {
    score,
    summary: str(raw.summary, 600),
    matched_skills: arr(raw.matched_skills).filter(x => x && x.skill).slice(0, 30).map(x => ({ skill: str(x.skill, 80), evidence: str(x.evidence, 300) })),
    missing_skills: arr(raw.missing_skills).filter(x => x && x.skill).slice(0, 30).map(x => ({ skill: str(x.skill, 80), importance: x.importance === 'must' ? 'must' : 'nice', suggestion: str(x.suggestion, 300) })),
    keywords_to_mirror: [...new Set(arr(raw.keywords_to_mirror).map(k => str(k, 60)).filter(Boolean))].slice(0, 30),
    strengths: arr(raw.strengths).map(s => str(s, 300)).filter(Boolean).slice(0, 3),
    risks: arr(raw.risks).map(s => str(s, 300)).filter(Boolean).slice(0, 3),
  };
  if (!value.summary) errors.push('summary missing');
  return { ok: errors.length === 0, errors, value };
}

// ids: the bullet ids we sent. Unknown ids are dropped; missing ones are reported (and kept as "unchanged").
export function validateBullets(raw, sent) {
  const errors = [];
  const byId = new Map();
  for (const b of arr(raw && raw.bullets)) {
    if (!b || typeof b.id !== 'string') continue;
    const orig = sent.find(s => s.id === b.id);
    if (!orig) { errors.push(`unknown id ${b.id}`); continue; }
    if (byId.has(b.id)) continue;
    byId.set(b.id, { id: b.id, original: orig.text, rewritten: str(b.rewritten, 600) || orig.text, keywords_used: arr(b.keywords_used).map(k => str(k, 60)).filter(Boolean), changed_facts: !!b.changed_facts, note: str(b.note, 300) });
  }
  const value = sent.map(s => byId.get(s.id) || (errors.push(`missing ${s.id}`), { id: s.id, original: s.text, rewritten: s.text, keywords_used: [], changed_facts: false, note: 'No rewrite returned for this bullet.' }));
  return { ok: errors.length === 0, errors, value };
}

const VERDICTS = ['supported', 'stretched', 'unsupported'];
export function validateClaims(raw) {
  const errors = [];
  const claims = arr(raw && raw.claims).filter(c => c && typeof c.id === 'string' && c.id).map(c => {
    const verdict = VERDICTS.includes(c.verdict) ? c.verdict : (errors.push('bad verdict ' + c.id), 'stretched');
    return { id: str(c.id, 40), verdict, quote: str(c.quote, 300), why: str(c.why, 300) || (verdict === 'supported' ? '' : 'This wording goes beyond the resume.'), safer: verdict === 'supported' ? '' : str(c.safer, 600) };
  });
  if (!claims.length) errors.push('no claims');
  return { ok: errors.length === 0, errors, value: { claims } };
}

export function validateInterview(raw) {
  const errors = [];
  const qs = arr(raw && raw.questions).filter(q => q && q.question).slice(0, 12).map(q => ({
    question: str(q.question, 300),
    type: ['behavioral', 'role', 'gap'].includes(q.type) ? q.type : 'role',
    why_asked: str(q.why_asked, 300),
    star: { situation: str(q.star && q.star.situation, 400), task: str(q.star && q.star.task, 400), action: str(q.star && q.star.action, 500), result: str(q.star && q.star.result, 400) },
    source_bullet: str(q.source_bullet, 400),
  }));
  if (!qs.length) errors.push('no questions');
  return { ok: errors.length === 0, errors, value: { questions: qs } };
}
