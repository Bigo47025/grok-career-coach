// Local overclaim checks. No API call: compare a rewrite to the resume and flag actions,
// ownership, or scope the source does not state. A new number is still caught in diff.js.
import { newNumbers } from './diff.js';

const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (text, word) => new RegExp('\\b' + escRe(word) + '\\b', 'i').test(text);
const STOP = new Set('a an the of to for and or in on with from by at as is was were be been being that this it their our my i we you they them your'.split(' '));

// Verbs that assert a new action. Bare "present" is skipped so a date like "Present" is not a claim.
const RISKY = [
  { id: 'present', words: ['presented', 'presenting', 'presents'], label: 'presented' },
  { id: 'pitch', words: ['pitched', 'pitching'], label: 'pitched' },
  { id: 'brief', words: ['briefed', 'briefing'], label: 'briefed' },
  { id: 'advise', words: ['advised', 'advising'], label: 'advised' },
  { id: 'consult', words: ['consulted', 'consulting'], label: 'consulted' },
  { id: 'train', words: ['trained'], label: 'trained' },
  { id: 'mentor', words: ['mentored', 'mentoring'], label: 'mentored' },
  { id: 'coach', words: ['coached', 'coaching'], label: 'coached' },
  { id: 'teach', words: ['taught', 'teaching'], label: 'taught' },
  { id: 'negotiate', words: ['negotiated', 'negotiating'], label: 'negotiated' },
  { id: 'sell', words: ['sold', 'selling'], label: 'sold' },
  { id: 'persuade', words: ['persuaded', 'persuading'], label: 'persuaded' },
  { id: 'speak', words: ['spoke', 'spoken'], label: 'spoke' },
  { id: 'report', words: ['reported'], label: 'reported' },
  { id: 'lead', words: ['led', 'leading', 'leads', 'lead'], label: 'led', ownership: true },
  { id: 'own', words: ['owned', 'owning', 'owns', 'own'], label: 'owned', ownership: true },
  { id: 'direct', words: ['directed', 'directing'], label: 'directed', ownership: true },
  { id: 'manage', words: ['managed', 'managing', 'manages'], label: 'managed', ownership: true },
  { id: 'head', words: ['headed', 'heading'], label: 'headed', ownership: true },
  { id: 'spearhead', words: ['spearheaded', 'spearheading'], label: 'spearheaded', ownership: true },
  { id: 'champion', words: ['championed', 'championing'], label: 'championed', ownership: true },
  { id: 'supervise', words: ['supervised', 'supervising'], label: 'supervised', ownership: true },
  { id: 'oversee', words: ['oversaw', 'overseeing'], label: 'oversaw', ownership: true },
  { id: 'found', words: ['founded', 'founding'], label: 'founded', ownership: true },
  { id: 'hire', words: ['hired', 'hiring'], label: 'hired', ownership: true },
];
const OWNERSHIP_WORDS = RISKY.filter(e => e.ownership).flatMap(e => e.words.concat(e.id === 'own' ? ['ownership'] : []));
const WEAK = ['helped', 'assisted', 'supported', 'aided', 'contributed', 'participated'];
const SAFE_LEADS = /^(made|built|created|developed|wrote|designed|started|ran|run|did|produced|prepared|kept|maintained|handled|worked|helped|assisted|supported|counted|fixed|improved|reduced|cut|tracked|showed|used|cleaned|reconciled)$/i;
const SCOPE_PHRASES = ['enterprise-wide', 'company-wide', 'organization-wide', 'org-wide', 'cross-functional', 'c-suite', 'c-level', 'end-to-end', 'single-handedly', 'senior leadership', 'executive team', 'executive leadership'];
const SCOPE_WORDS = ['enterprise', 'strategic', 'executive', 'stakeholder', 'stakeholders', 'solely'];

function foundWord(text, words) {
  for (const w of words) if (hasWord(text, w)) return w;
  return '';
}
function hasPhrase(text, phrase) {
  const p = escRe(phrase).replace(/\\-/g, '[- ]');
  return new RegExp('\\b' + p + '\\b', 'i').test(text);
}
function contentWords(s) {
  return [...new Set((String(s).toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []).filter(w => !STOP.has(w)))];
}
function bestQuote(resume, claim) {
  const lines = String(resume).split(/\n+/).map(l => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(l => l.length > 20 && l.length < 400);
  const cw = contentWords(claim);
  let best = '', score = 0;
  for (const line of lines) {
    const lw = new Set(contentWords(line));
    let s = 0;
    for (const w of cw) if (lw.has(w)) s += 1;
    if (s > score) { score = s; best = line; }
  }
  return score >= 2 ? best : '';
}
// "evidence of presenting" names a skill. It is not a claim that the person did it.
function mentionedNotClaimed(text, word) {
  if (!/ing$/i.test(word)) return false;
  return new RegExp('\\b(?:of|for|in|about|without|no|with|to|experience)\\s+' + escRe(word) + '\\b', 'i').test(text);
}
function evidenceQuote(source, claim) {
  const src = String(source || '').trim();
  if (!src) return '';
  if (src.length > 280 || src.includes('\n')) return bestQuote(src, claim) || src.slice(0, 280);
  return src;
}
function tidy(s) {
  return String(s || '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/\s+[-–—]\s*$/g, '').trim().replace(/^[,.;]\s*/, '').replace(/^[a-z]/, c => c.toUpperCase());
}
function replaceWord(text, word, repl) {
  return String(text).replace(new RegExp('\\b' + escRe(word) + '\\b', 'ig'), m => {
    const lower = repl.charAt(0).toLowerCase() + repl.slice(1);
    const upper = repl.charAt(0).toUpperCase() + repl.slice(1);
    return m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? upper : lower;
  });
}
function audienceFor(source) {
  const m = String(source).match(/\bfor\s+(?:the\s+)?leadership\s+team\b/i)
    || String(source).match(/\bfor\s+(?:the\s+)?[a-z]+\s+(?:team|group|staff|board)\b/i);
  return m ? m[0] : '';
}
function weakPhrase(source) {
  const m = String(source).match(new RegExp('\\b(' + WEAK.join('|') + ')\\b', 'i'));
  if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1) + ' with';
  if (/\bresponsible for\b/i.test(source)) return 'Responsible for';
  return '';
}

// Safer wording keeps the rewrite's shape but drops the stretch. Falls back to the resume line.
export function suggestSafer(source, rewritten, issue) {
  const quote = evidenceQuote(source, rewritten);
  const base = quote || String(source || '').trim();
  if (!issue) return base || String(rewritten || '').trim();
  if (issue.kind === 'scope') {
    const s = tidy(String(rewritten).replace(new RegExp(escRe(issue.word).replace(/\\-/g, '[- ]'), 'ig'), ' '));
    return s.split(/\s+/).length >= 4 ? s : (quote || s);
  }
  if (/^owns?$/i.test(issue.word) && /\bi\s+owns?\b/i.test(rewritten)) return tidy(rewritten.replace(/\bowns?\b/i, 'am responsible for'));
  if (issue.word === 'owns') return tidy(replaceWord(rewritten, 'owns', 'is responsible for'));
  if (issue.kind === 'ownership') {
    const repl = weakPhrase(base) || weakPhrase(source) || 'Helped with';
    return tidy(replaceWord(rewritten, issue.word, repl));
  }
  const lead = (base.match(/^([A-Za-z]+)/) || [])[1] || '';
  let s = SAFE_LEADS.test(lead) ? replaceWord(rewritten, issue.word, lead) : String(rewritten).replace(new RegExp('\\b' + escRe(issue.word) + '\\b', 'i'), '').trim();
  const forPhrase = audienceFor(base) || audienceFor(source);
  if (forPhrase) {
    const aud = forPhrase.replace(/^for\s+/i, '');
    s = s.replace(new RegExp('\\bto\\s+' + escRe(aud), 'i'), 'for ' + aud);
  }
  s = tidy(s);
  if (!s || hasWord(s, issue.word) || s.split(/\s+/).length < 4) return quote || tidy(rewritten);
  return s;
}

function explain(entry, word, source, ownership) {
  if (entry.id === 'present' && /\bleadership\b/i.test(source) && /\bfor\b[^.]{0,80}\bleadership\b/i.test(source))
    return 'This says you presented to leadership, but the resume only says the work was for the leadership team.';
  if (ownership) {
    const weak = (String(source).match(new RegExp('\\b(' + WEAK.join('|') + ')\\b', 'i')) || [])[1];
    if (weak) return `Ownership upgrade: the resume says "${weak}", and this wording says "${word}".`;
    if (/\bresponsible for\b/i.test(source)) return `Ownership upgrade: the resume says "responsible for", and this wording says "${word}".`;
  }
  return `New action: the resume does not say you ${entry.label}.`;
}

// source is the original bullet, or the whole resume when checking a sentence of prose.
export function claimIssues(source, rewritten) {
  const src = String(source || '');
  const out = String(rewritten || '');
  if (!out.trim()) return [];
  const issues = [];
  const quote = evidenceQuote(src, out);
  const supportedBy = text => {
    for (const w of OWNERSHIP_WORDS) if (hasWord(text, w)) return true;
    return false;
  };
  for (const entry of RISKY) {
    const word = foundWord(out, entry.words);
    if (!word || mentionedNotClaimed(out, word)) continue;
    const aliases = entry.words.concat(entry.id === 'own' ? ['ownership'] : []);
    if (aliases.some(w => hasWord(src, w))) continue;
    if (entry.ownership && supportedBy(src)) continue;
    const ownership = !!(entry.ownership && (WEAK.some(w => hasWord(src, w)) || /\bresponsible for\b/i.test(src)));
    const issue = { id: entry.id, kind: ownership ? 'ownership' : 'verb', word, cls: 'bad', text: ownership ? 'Ownership upgrade' : 'Stretched claim', why: explain(entry, word, src, ownership), quote, safer: '' };
    issue.safer = suggestSafer(src, out, issue);
    issues.push(issue);
  }
  for (const phrase of SCOPE_PHRASES) {
    if (hasPhrase(out, phrase) && !hasPhrase(src, phrase)) {
      const issue = { id: 'scope', kind: 'scope', word: phrase, cls: 'bad', text: 'Scope upgrade', why: `Scope upgrade: "${phrase}" is not in the resume.`, quote, safer: '' };
      issue.safer = suggestSafer(src, out, issue);
      issues.push(issue);
    }
  }
  for (const word of SCOPE_WORDS) {
    if (!hasWord(out, word) || hasWord(src, word)) continue;
    if (issues.some(i => i.kind === 'scope' && i.word.toLowerCase().includes(word))) continue;
    const issue = { id: 'scope', kind: 'scope', word, cls: 'bad', text: 'Scope upgrade', why: `Scope upgrade: "${word}" is not in the resume.`, quote, safer: '' };
    issue.safer = suggestSafer(src, out, issue);
    issues.push(issue);
  }
  let combined = out;
  for (const issue of issues) {
    const still = issue.kind === 'scope' ? hasPhrase(combined, issue.word) : hasWord(combined, issue.word);
    if (still) combined = suggestSafer(src, combined, issue);
  }
  const safer = tidy(combined);
  for (const issue of issues) issue.safer = safer;
  return issues.slice(0, 4);
}

export function proseIssues(text, resumeText) {
  const sentences = String(text || '').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 1);
  const out = [];
  for (const sentence of sentences) {
    for (const issue of claimIssues(resumeText, sentence)) out.push({ ...issue, sentence });
  }
  return out.slice(0, 6);
}

// Model verdicts from the optional second pass, plus the local checks above.
export function reviewFlags(bullet, resumeText = '') {
  const original = bullet.original || '';
  const rewritten = bullet.rewritten || '';
  const flags = [];
  if (bullet.changed_facts) flags.push({ cls: 'bad', text: 'Model says a fact changed' });
  const nn = newNumbers(original, rewritten, resumeText);
  if (nn.length) flags.push({ cls: 'bad', text: 'New number not in your resume: ' + nn.join(', ') });
  if (/\[add a number[^\]]*\]/i.test(rewritten)) flags.push({ cls: 'warn', text: 'Fill in the [add a number] placeholder' });
  const local = claimIssues(original, rewritten);
  const claim = bullet.claim;
  const modelBad = claim && claim.verdict && claim.verdict !== 'supported';
  if (modelBad) {
    const fallback = local[0];
    flags.push({
      cls: 'bad', kind: 'stretch',
      text: claim.verdict === 'unsupported' ? 'Unsupported claim' : 'Stretched claim',
      why: claim.why || (fallback && fallback.why) || 'This wording goes beyond the resume.',
      quote: claim.quote || (fallback && fallback.quote) || original,
      safer: claim.safer || (fallback && fallback.safer) || original,
    });
  } else {
    for (const issue of local) flags.push({ cls: 'bad', kind: 'stretch', text: issue.text, why: issue.why, quote: issue.quote, safer: issue.safer });
  }
  return flags;
}

export function proseFlags(text, resumeText, claims = []) {
  const local = proseIssues(text, resumeText);
  const bad = (claims || []).filter(c => c && c.verdict && c.verdict !== 'supported');
  const flags = bad.map(c => ({
    cls: 'bad', kind: 'stretch',
    text: c.verdict === 'unsupported' ? 'Unsupported claim' : 'Stretched claim',
    why: c.why || 'This wording goes beyond the resume.',
    quote: c.quote || '',
    safer: c.safer || '',
    sentence: c.sentence || text,
  }));
  for (const issue of local) {
    const covered = bad.some(c => c.sentence && (c.sentence === issue.sentence || c.sentence.includes(issue.sentence)));
    if (!covered) flags.push({ cls: 'bad', kind: 'stretch', text: issue.text, why: issue.why, quote: issue.quote, safer: issue.safer, sentence: issue.sentence });
  }
  return flags.slice(0, 6);
}

// Accept-all skips invented numbers, self-reported fact changes, and stretches.
export function isBlocking(flags) { return flags.some(f => f.kind === 'stretch' || f.cls === 'bad'); }
