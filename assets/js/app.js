// Grok Career Coach: UI wiring. Logic lives in small modules that are unit tested (see /tests).
import { MODELS, DEFAULT_MODEL, estimateTokens, expectedOutputTokens, ticksToUsd, formatUsd, modelById, combineEstimate } from './cost.js';
import { TASKS, TONES, buildRequest, requestChars, previewClaims } from './prompts.js';
import { streamResponse } from './api.js';
import { parseJSONLoose, parsePartialJSON, validateMatch, validateBullets, validateInterview, validateClaims } from './json.js';
import { wordDiff } from './diff.js';
import { reviewFlags, proseFlags, isBlocking } from './claims.js';
import { builderToText, extractBullets, textToBuilder, applyBullets, parseResumeJSON, isBuilderResume, BUILDER_KEY } from './resume.js';
import { getKey, setKey, forgetKey, looksLikeKey, loadState, saveState, readBuilderResume } from './store.js';
import { SAMPLE_JOB, SAMPLE_RESUME, DEMO } from './demo.js';
import { download, slug, pdfToText, coverLetterPdf } from './files.js';

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TASK_LIST = ['match', 'bullets', 'cover', 'interview'];
const META = {
  match: { title: 'Match analysis', blurb: 'A calibrated score, the skills you already show, the gaps, and the job-post keywords worth mirroring.' },
  bullets: { title: 'Tailored bullets', blurb: 'Each bullet rewritten for this job, shown side by side. Stretched wording is flagged. Accept or reject each one.' },
  cover: { title: 'Cover letter', blurb: 'A first draft in your chosen tone, using only facts from your resume.' },
  interview: { title: 'Interview prep', blurb: 'The questions you are most likely to get, with STAR outlines drawn from your resume.' },
};

// ---------- state ----------
const saved = loadState();
const st = {
  job: saved.job || '', resumeText: saved.resumeText || '', resumeObj: saved.resumeObj && isBuilderResume(saved.resumeObj) ? saved.resumeObj : null,
  builderText: saved.builderText || '', model: MODELS.some(m => m.id === saved.model) ? saved.model : DEFAULT_MODEL,
  tone: TONES[saved.tone] ? saved.tone : 'confident', extra: saved.extra || '', count: saved.count || 6,
  results: saved.results || {}, decisions: saved.decisions || {}, usage: {}, demo: !!saved.demo, verify: !!saved.verify, tab: 'match',
};
const running = {}; const streaming = {}; const errors = {}; const thinking = {}; const verifying = {};
const VERIFIED = new Set(['match', 'bullets', 'cover']);
let templates = {}, schemas = {}, promptsReady = false;
const persist = () => saveState({ job: st.job, resumeText: st.resumeText, resumeObj: st.resumeObj, builderText: st.builderText, model: st.model, tone: st.tone, extra: st.extra, count: st.count, results: st.results, decisions: st.decisions, demo: st.demo, verify: st.verify });

const resumeObj = () => (st.resumeObj && st.resumeText === st.builderText ? st.resumeObj : textToBuilder(st.resumeText));
const bullets = () => extractBullets(resumeObj());
const isDemo = () => st.demo && st.job === SAMPLE_JOB && st.resumeText === builderToText(SAMPLE_RESUME);

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
async function copy(text, what = 'Copied') { try { await navigator.clipboard.writeText(text); toast(what); } catch { toast('Copy failed: select the text and copy it manually'); } }

// ---------- prompts ----------
async function loadPrompts() {
  const md = ['system.md', 'match.md', 'bullets.md', 'cover-letter.md', 'interview.md', 'verify.md'];
  const js = ['match.json', 'bullets.json', 'interview.json', 'verify.json'];
  const get = async (p, kind) => { const r = await fetch('prompts/' + p); if (!r.ok) throw new Error(p); return kind === 'json' ? r.json() : r.text(); };
  const [a, b] = await Promise.all([Promise.all(md.map(f => get(f))), Promise.all(js.map(f => get('schemas/' + f, 'json')))]);
  md.forEach((f, i) => { templates[f] = a[i]; }); js.forEach((f, i) => { schemas[f] = b[i]; });
  promptsReady = true;
}
function requestFor(task) {
  return buildRequest(task, { templates, schemas, job: st.job, resume: st.resumeText, bullets: bullets(), tone: st.tone, extra: st.extra, count: st.count, model: st.model });
}
function verifyBody(claims) {
  return buildRequest('verify', { templates, schemas, job: '', resume: st.resumeText, claims, model: st.model, bullets: [] });
}
function estimate(task) {
  if (!promptsReady) return null;
  try {
    const body = requestFor(task);
    const inTok = estimateTokens(requestChars(body)), outTok = expectedOutputTokens(task, { bullets: bullets().length, count: st.count });
    let extraIn = 0, extraOut = 0;
    if (VERIFIED.has(task)) {
      const claims = previewClaims(task, bullets());
      if (claims.length) {
        extraIn = estimateTokens(requestChars(verifyBody(claims)));
        extraOut = expectedOutputTokens('verify', { claims: claims.length });
      }
    }
    return combineEstimate(st.model, inTok, outTok, extraIn, extraOut, !!st.verify && extraIn > 0);
  } catch { return null; }
}
function estimateText(task, est, demo) {
  if (demo) return 'Example output · no API call · $0';
  if (!est) return '';
  let line = `≈ ${k(est.inTok)} tokens in / ~${k(est.outTok)} out · about ${formatUsd(est.usd)} with ${modelById(st.model).id}`;
  if (VERIFIED.has(task) && est.extraUsd > 0) line += est.verify ? ` · includes a claim check (about ${formatUsd(est.extraUsd)} of this)` : ` · claim check off (about ${formatUsd(est.extraUsd)} more to turn it on)`;
  return line;
}
const k = n => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));

// ---------- key card ----------
function renderKey() {
  const has = !!getKey();
  $('#keyState').textContent = has ? 'Saved in this browser' : 'No key';
  $('#keyState').className = 'pill ' + (has ? 'ok' : 'warn');
  $('#keyBtnTxt').textContent = has ? 'Key saved' : 'Add API key';
  $('#keyDot').className = 'dot ' + (has ? 'on' : '');
  $('#keyForget').disabled = !has;
  $('#keyInput').value = has ? '••••••••••••' + getKey().slice(-4) : '';
  $('#keyInput').dataset.masked = has ? '1' : '';
}
function initKey() {
  $('#model').innerHTML = MODELS.map(m => `<option value="${m.id}">${esc(m.label)} · $${m.input}/$${m.output} per 1M tokens</option>`).join('');
  $('#model').value = st.model;
  $('#model').addEventListener('change', e => { st.model = e.target.value; persist(); renderAll(); });
  const toggle = $('#verifyToggle');
  if (toggle) { toggle.checked = !!st.verify; toggle.addEventListener('change', e => { st.verify = e.target.checked; persist(); renderAll(); }); }
  $('#keyInput').addEventListener('focus', e => { if (e.target.dataset.masked) { e.target.value = ''; e.target.dataset.masked = ''; } });
  $('#keyShow').addEventListener('click', e => { const i = $('#keyInput'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; e.target.textContent = show ? 'Hide' : 'Show'; e.target.setAttribute('aria-pressed', show); });
  $('#keySave').addEventListener('click', () => {
    const v = $('#keyInput').value.trim();
    if ($('#keyInput').dataset.masked) return toast('Key already saved');
    if (!v) return toast('Paste your key first');
    if (!looksLikeKey(v)) return toast('That does not look like an xAI key (it should start with xai-)');
    setKey(v); renderKey(); renderAll(); toast('Key saved in this browser only');
  });
  $('#keyForget').addEventListener('click', () => { forgetKey(); renderKey(); renderAll(); toast('Key deleted from this browser'); });
  $('#keyBtn').addEventListener('click', () => { const c = $('#keyCard'); c.scrollIntoView({ behavior: 'smooth', block: 'start' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1200); $('#keyInput').focus({ preventScroll: true }); });
  renderKey();
}

// ---------- inputs ----------
function setResumeFromBuilder(obj, label) {
  st.resumeObj = obj; st.builderText = builderToText(obj); st.resumeText = st.builderText;
  $('#resume').value = st.resumeText; inputsChanged(); toast(label);
}
function inputsChanged() {
  $('#jobCount').textContent = st.job ? `${st.job.split(/\s+/).filter(Boolean).length} words` : '';
  const b = bullets();
  $('#resCount').textContent = st.resumeText ? `${st.resumeText.split(/\s+/).filter(Boolean).length} words` : '';
  $('#resInfo').innerHTML = !st.resumeText ? '' : b.length
    ? `Found <strong>${b.length} bullet${b.length > 1 ? 's' : ''}</strong>${isDemo() ? ' in the fictional sample resume' : st.resumeObj && st.resumeText === st.builderText ? ' from your Resume Builder data' : ''}.`
    : 'No bullet points found yet. Put each bullet on its own line starting with - or • so they can be rewritten.';
  $('#demoBanner').hidden = !isDemo();
  persist(); renderAll();
}
function initInputs() {
  $('#job').value = st.job; $('#resume').value = st.resumeText;
  let t;
  $('#job').addEventListener('input', e => { st.job = e.target.value; clearTimeout(t); t = setTimeout(inputsChanged, 250); });
  $('#resume').addEventListener('input', e => { st.resumeText = e.target.value; clearTimeout(t); t = setTimeout(inputsChanged, 250); });
  $('#resFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 8e6) return toast('That file is over 8 MB');
    try {
      const text = /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? await pdfToText(f) : await f.text();
      if (!text.trim()) return toast('No text found. Scanned PDFs have no text layer; paste the text instead.');
      st.resumeObj = null; st.resumeText = text.trim(); $('#resume').value = st.resumeText; inputsChanged(); toast('Resume text loaded from ' + f.name);
    } catch (err) { toast('Could not read that file: ' + err.message); }
  });
  $('#resJson').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { setResumeFromBuilder(parseResumeJSON(await f.text()), 'Resume Builder file loaded'); } catch (err) { toast(err.message); }
  });
  $('#resBuilder').addEventListener('click', () => {
    const r = readBuilderResume(BUILDER_KEY);
    if (!r || !isBuilderResume(r)) return toast('No Resume Builder data in this browser yet. Open Resume Builder first, or open its .json backup.');
    setResumeFromBuilder(r, 'Loaded your Resume Builder resume (read-only)');
  });
  $('#demoBtn').addEventListener('click', startDemo);
  $('#exitDemo').addEventListener('click', () => { st.demo = false; st.job = ''; st.resumeText = ''; st.resumeObj = null; st.results = {}; st.decisions = {}; $('#job').value = ''; $('#resume').value = ''; inputsChanged(); $('#job').focus(); });
}
function startDemo() {
  TASK_LIST.forEach(t => running[t] && running[t].abort());
  st.demo = true; st.job = SAMPLE_JOB; $('#job').value = SAMPLE_JOB;
  st.resumeObj = JSON.parse(JSON.stringify(SAMPLE_RESUME)); st.builderText = builderToText(SAMPLE_RESUME); st.resumeText = st.builderText; $('#resume').value = st.resumeText;
  st.results = {}; st.decisions = {}; st.usage = {}; Object.keys(errors).forEach(k => delete errors[k]);
  inputsChanged(); selectTab('match'); runTask('match');
  if (window.matchMedia('(max-width: 900px)').matches) document.querySelector('.results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- tabs ----------
function selectTab(name) {
  st.tab = name;
  document.querySelectorAll('[role=tab]').forEach(b => { const on = b.id === 'tab-' + name; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll('.panel').forEach(p => { p.hidden = p.id !== 'panel-' + name; });
}
function initTabs() {
  const tabs = [...document.querySelectorAll('[role=tab]')];
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => selectTab(b.id.slice(4)));
    b.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); selectTab(n.id.slice(4));
    });
  });
}

// ---------- running ----------
function canRun(task) {
  if (st.job.trim().length < 80) return 'Paste a job post first (at least a few lines).';
  if (st.resumeText.trim().length < 80) return 'Add your resume first.';
  if (task === 'bullets' && !bullets().length) return 'No bullet points found in your resume. Put each bullet on its own line starting with - or •.';
  return '';
}
function simulate(text, { signal, onDelta }) {
  // Replays a canned answer in small chunks so demo mode shows the same streaming UI.
  return new Promise((resolve, reject) => {
    let i = 0; const step = Math.max(12, Math.ceil(text.length / 40));
    const tick = () => {
      if (signal.aborted) { const e = new Error('Stopped.'); e.kind = 'stopped'; e.partial = text.slice(0, i); return reject(e); }
      i = Math.min(text.length, i + step); onDelta(text.slice(0, i));
      if (i >= text.length) resolve({ text, usage: null }); else setTimeout(tick, 22);
    };
    setTimeout(tick, 120);
  });
}
async function runTask(task) {
  if (running[task]) return;
  const why = canRun(task); if (why) { errors[task] = { kind: 'input', message: why }; renderPanel(task); return; }
  const demo = isDemo();
  const key = getKey();
  if (!demo && !key) { errors[task] = { kind: 'auth', message: 'Add your xAI API key (top of the page), or press Try the demo to see example output.' }; renderPanel(task); $('#keyBtn').click(); return; }
  if (!demo && !promptsReady) { errors[task] = { kind: 'input', message: 'Prompts are still loading. Try again in a second.' }; renderPanel(task); return; }
  const ctrl = new AbortController(); running[task] = ctrl; delete errors[task]; streaming[task] = ''; thinking[task] = false; st.usage[task] = null;
  const sent = bullets();
  renderPanel(task);
  let raf = 0;
  const onDelta = text => { streaming[task] = text; thinking[task] = false; if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderPanel(task); }); };
  try {
    let out;
    if (demo) out = await simulate(task === 'cover' ? DEMO.cover : JSON.stringify(DEMO[task], null, 1), { signal: ctrl.signal, onDelta });
    else out = await streamResponse({ key, body: requestFor(task), signal: ctrl.signal, onDelta, onThinking: () => { if (!thinking[task]) { thinking[task] = true; renderPanel(task); } } });
    st.results[task] = finalize(task, out.text, sent);
    st.results[task].demo = demo;
    st.usage[task] = out.usage;
    if (task === 'bullets') { st.decisions = {}; }
    if (!demo && st.verify && VERIFIED.has(task)) await verifyResult(task, ctrl, key);
  } catch (e) {
    errors[task] = { kind: e.kind || 'error', message: e.message, partial: e.partial };
  } finally {
    cancelAnimationFrame(raf); delete running[task]; delete streaming[task]; thinking[task] = false; verifying[task] = false;
    persist(); renderPanel(task); if (task === 'bullets' || task === 'cover') renderPanel('export');
  }
}
function claimsFromResult(task) {
  if (task === 'bullets' && st.results.bullets) return st.results.bullets.data.filter(b => (b.rewritten || '').trim() && b.rewritten.trim() !== (b.original || '').trim()).slice(0, 40).map(b => ({ id: b.id, text: b.rewritten }));
  if (task === 'match' && st.results.match) {
    const d = st.results.match.data;
    const claims = [];
    if (d.summary) claims.push({ id: 'summary', text: d.summary });
    (d.strengths || []).slice(0, 3).forEach((s, i) => { if (s) claims.push({ id: 'strength-' + i, text: s }); });
    return claims;
  }
  if (task === 'cover' && st.results.cover) return String(st.results.cover.text || '').split(/\n\s*\n/).map(s => s.trim()).filter(s => s.length > 40).slice(0, 8).map((p, i) => ({ id: 'p' + i, text: p }));
  return [];
}
function applyVerdicts(task, sent, claims) {
  const byId = new Map((claims || []).map(c => [c.id, c]));
  if (task === 'bullets') {
    for (const b of st.results.bullets.data) { const c = byId.get(b.id); if (c) b.claim = { ...c, forText: b.rewritten }; }
    return;
  }
  st.results[task].claims = sent.map(s => { const c = byId.get(s.id); return c ? { ...c, sentence: s.text } : null; }).filter(Boolean);
}
function addUsage(a, b) {
  if (!b) return a; if (!a) return b;
  const n = key => (Number(a[key]) || 0) + (Number(b[key]) || 0);
  const out = { input_tokens: n('input_tokens'), output_tokens: n('output_tokens') };
  if (a.cost_in_usd_ticks != null || b.cost_in_usd_ticks != null) out.cost_in_usd_ticks = n('cost_in_usd_ticks');
  const ar = a.output_tokens_details && a.output_tokens_details.reasoning_tokens || 0;
  const br = b.output_tokens_details && b.output_tokens_details.reasoning_tokens || 0;
  if (ar || br) out.output_tokens_details = { reasoning_tokens: ar + br };
  return out;
}
async function verifyResult(task, ctrl, key) {
  const checked = claimsFromResult(task);
  if (!checked.length) return;
  verifying[task] = true;
  renderPanel(task);
  try {
    const vout = await streamResponse({ key, body: verifyBody(checked), signal: ctrl.signal, onDelta: () => {} });
    let parsed;
    try { parsed = validateClaims(parseJSONLoose(vout.text)); }
    catch { st.results[task].verifyNote = 'Claim check replied in an unexpected shape. Local checks still apply.'; return; }
    applyVerdicts(task, checked, parsed.value.claims);
    st.usage[task] = addUsage(st.usage[task], vout.usage);
    if (!parsed.ok) st.results[task].verifyNote = 'Claim check returned an incomplete reply. Local checks still apply.';
  } catch (e) {
    if (e.kind === 'stopped') throw e;
    st.results[task].verifyNote = 'Claim check did not finish. Local checks still apply.';
  }
}
function finalize(task, text, sent) {
  if (task === 'cover') { const t = text.trim(); if (!t) throw Object.assign(new Error('The reply was empty. Try again.'), { kind: 'parse' }); return { text: t }; }
  let raw; try { raw = parseJSONLoose(text); } catch (e) { throw Object.assign(new Error('Grok replied, but not in the expected JSON shape. Try again.'), { kind: 'parse', partial: text }); }
  const v = task === 'match' ? validateMatch(raw) : task === 'bullets' ? validateBullets(raw, sent) : validateInterview(raw);
  if (!v.value || (task !== 'bullets' && !v.ok && task === 'interview')) throw Object.assign(new Error('The reply was missing required fields: ' + v.errors.join(', ')), { kind: 'parse' });
  return { data: v.value, warnings: v.errors };
}
async function runAll() { for (const t of TASK_LIST) { if (errors.__stopAll) break; await runTask(t); if (errors[t] && ['auth', 'input', 'stopped'].includes(errors[t].kind)) break; } delete errors.__stopAll; }

// ---------- rendering ----------
function header(task) {
  const r = !!running[task], demo = isDemo(), est = estimate(task);
  const estTxt = estimateText(task, est, demo);
  const u = st.usage[task];
  const usageTxt = u ? `Used ${k(u.input_tokens || 0)} in / ${k(u.output_tokens || 0)} out${u.output_tokens_details && u.output_tokens_details.reasoning_tokens ? ` (${k(u.output_tokens_details.reasoning_tokens)} thinking)` : ''}${u.cost_in_usd_ticks != null ? ` · cost ${formatUsd(ticksToUsd(u.cost_in_usd_ticks))}` : ''}` : '';
  return `<div class="ph">
    <div class="ph-t"><h2>${META[task].title}</h2><p class="hint">${META[task].blurb}</p></div>
    <div class="ph-a">
      ${r ? `<button type="button" class="btn danger" data-stop="${task}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>Stop</button>`
        : `<button type="button" class="btn primary" data-run="${task}">${demo ? 'Show example' : st.results[task] ? 'Run again' : 'Run with Grok'}</button>`}
      ${task === 'match' && !r ? `<button type="button" class="btn" data-runall>Run all four</button>` : ''}
    </div>
  </div>
  <p class="est" data-est="${task}">${esc(estTxt)}${usageTxt ? ` <span class="used">${esc(usageTxt)}</span>` : ''}</p>`;
}
function statusBox(task) {
  if (running[task]) {
    if (verifying[task]) return `<div class="status live" role="status"><span class="spin" aria-hidden="true"></span>Checking each claim against your resume…</div>`;
    const n = (streaming[task] || '').length;
    return `<div class="status live" role="status"><span class="spin" aria-hidden="true"></span>${n ? `Streaming… ${k(n)} characters` : thinking[task] ? 'Grok is thinking…' : 'Sending to Grok…'}</div>`;
  }
  const note = st.results[task] && st.results[task].verifyNote ? `<div class="status warn" role="status">${esc(st.results[task].verifyNote)}</div>` : '';
  const e = errors[task]; if (!e) return note;
  const title = { auth: 'API key problem', rate: 'Rate limited', network: 'Network problem', timeout: 'Timed out', stopped: 'Stopped', parse: 'Unexpected reply', model: 'Model unavailable', input: 'Missing input', server: 'xAI server error' }[e.kind] || 'Something went wrong';
  return `<div class="status ${e.kind === 'stopped' ? 'info' : e.kind === 'input' ? 'warn' : 'bad'}" role="alert"><strong>${title}.</strong> ${esc(e.message)}${e.partial ? ' <span class="hint">The partial reply is kept below.</span>' : ''}</div>` + note;
}
function exampleTag(task) { const r = st.results[task]; return (running[task] ? isDemo() : r && r.demo) ? '<span class="tag-example">Example output</span>' : ''; }

function claimHtml(flags, area, extra = '') {
  return (flags || []).filter(f => f.kind === 'stretch').map((f, i) => {
    const offer = f.safer && f.safer.trim() && f.safer.trim() !== (f.sentence || '').trim();
    return `<div class="claim" role="note"><span class="pill bad">${esc(f.text)}</span><p>${esc(f.why)}</p>${f.quote ? `<p class="src">From your resume: <q>${esc(f.quote)}</q></p>` : ''}${offer ? `<button type="button" class="btn sm" data-safer-area="${area}" data-safer-i="${i}" ${extra}>Use safer wording</button>` : ''}</div>`;
  }).join('');
}
function liveClaims(claims, text) { return (claims || []).filter(c => !c.sentence || String(text || '').includes(c.sentence)); }
function renderMatch(d, partial) {
  if (!d) return '';
  const score = d.score | 0, tone = score >= 75 ? 'ok' : score >= 55 ? 'warn' : 'bad';
  const claims = partial ? [] : ((st.results.match && st.results.match.claims) || []);
  const summaryFlags = partial ? [] : proseFlags(d.summary || '', st.resumeText, liveClaims(claims.filter(c => c.id === 'summary'), d.summary || ''));
  return `<div class="match">
    <div class="score-card">
      <div class="ring ${tone}" style="--p:${score}" role="img" aria-label="Match score ${score} out of 100"><span>${score}</span><small>/100</small></div>
      <div><h3>${score >= 75 ? 'Strong match' : score >= 55 ? 'Promising, with gaps' : 'Long shot as written'}</h3><p>${esc(d.summary)}</p></div>
    </div>
    ${claimHtml(summaryFlags, 'match-summary')}
    <div class="cols">
      <div class="box"><h3><span class="pill ok">${(d.matched_skills || []).length}</span> You already show</h3><ul class="list">${(d.matched_skills || []).map(m => `<li><strong>${esc(m.skill)}</strong>${m.evidence ? `<q>${esc(m.evidence)}</q>` : ''}</li>`).join('')}</ul></div>
      <div class="box"><h3><span class="pill bad">${(d.missing_skills || []).length}</span> Gaps</h3><ul class="list">${(d.missing_skills || []).map(m => `<li><strong>${esc(m.skill)}</strong> <span class="badge ${m.importance}">${m.importance === 'must' ? 'Required' : 'Nice to have'}</span><span class="sub">${esc(m.suggestion)}</span></li>`).join('')}</ul></div>
    </div>
    ${(d.keywords_to_mirror || []).length ? `<div class="box"><h3>Keywords to mirror <span class="hint">click to copy</span></h3><div class="chips">${d.keywords_to_mirror.map(w => `<button type="button" class="chip" data-copy="${esc(w)}">${esc(w)}</button>`).join('')}</div></div>` : ''}
    <div class="cols">
      ${(d.strengths || []).length ? `<div class="box"><h3>Strengths</h3><ul class="dots">${d.strengths.map((s, i) => `<li>${esc(s)}${partial ? '' : claimHtml(proseFlags(s, st.resumeText, liveClaims(claims.filter(c => c.id === 'strength-' + i), s)), 'match-strength', `data-safer-s="${i}"`)}</li>`).join('')}</ul></div>` : ''}
      ${(d.risks || []).length ? `<div class="box"><h3>Risks to address</h3><ul class="dots">${d.risks.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
    </div>
    ${partial ? '' : `<div class="row end"><button type="button" class="btn sm" data-copy-match>Copy analysis</button></div>`}
  </div>`;
}
const diffHtml = (parts, side) => parts.map(p => p.type === 'same' ? esc(p.text) : p.type === (side === 'old' ? 'del' : 'add') ? `<mark class="${p.type}">${esc(p.text)}</mark>` : '').join('');
function renderBullets(list, partial) {
  if (!list || !list.length) return '';
  const resumeText = st.resumeText;
  const groups = [];
  for (const b of list) {
    const src = bullets().find(x => x.id === b.id); const ctx = src ? src.context : '';
    let g = groups[groups.length - 1]; if (!g || g.ctx !== ctx) groups.push(g = { ctx, items: [] }); g.items.push({ ...b, original: b.original || (src && src.text) || '' });
  }
  const acc = Object.values(st.decisions).filter(d => d.accepted).length;
  return `<div class="warnbox"><strong>Never invents experience.</strong> Grok is told to keep every fact from your original bullet. This app flags a new number, a rewrite the model marks as changing a fact, and wording that upgrades what you did, such as "presented to leadership" when your resume only says the work was for the leadership team. Accept all unflagged skips those lines.</div>
  ${partial ? '' : `<div class="row between"><span class="hint" id="accCount">${acc} of ${list.length} accepted</span><span class="row"><button type="button" class="btn sm" data-accept-safe>Accept all unflagged</button><button type="button" class="btn sm ghost" data-reset-dec>Reset</button></span></div>`}
  ${groups.map(g => `<div class="bgroup">${g.ctx ? `<h3 class="bctx">${esc(g.ctx)}</h3>` : ''}${g.items.map(b => bulletCard(b, resumeText, partial)).join('')}</div>`).join('')}`;
}
function flagsFor(b, resumeText) {
  const claim = b.claim && b.claim.forText === b.rewritten ? b.claim : null;
  return reviewFlags({ original: b.original, rewritten: b.rewritten, changed_facts: b.changed_facts, claim }, resumeText);
}
function bulletCard(b, resumeText, partial) {
  const dec = st.decisions[b.id] || {}; const text = dec.text != null ? dec.text : b.rewritten;
  const parts = wordDiff(b.original, text); const flags = flagsFor({ ...b, rewritten: text }, resumeText);
  const plain = flags.filter(f => f.kind !== 'stretch');
  const state = dec.accepted === true ? 'accepted' : dec.accepted === false ? 'rejected' : '';
  const flagged = flags.some(f => f.cls === 'bad' || f.kind === 'stretch');
  return `<article class="bcard ${state}${flagged ? ' flagged' : ''}" data-bid="${esc(b.id)}">
    <div class="bcols">
      <div class="bside"><span class="lbl">Original</span><p>${diffHtml(parts, 'old')}</p></div>
      <div class="bside new"><span class="lbl">Tailored</span>${dec.editing ? `<textarea class="bedit" aria-label="Edit tailored bullet">${esc(text)}</textarea>` : `<p>${diffHtml(parts, 'new')}</p>`}</div>
    </div>
    ${plain.length || (b.keywords_used || []).length || b.note ? `<div class="bmeta">${plain.map(f => `<span class="pill ${f.cls}">${esc(f.text)}</span>`).join('')}${(b.keywords_used || []).map(w => `<span class="kw">${esc(w)}</span>`).join('')}${b.note ? `<span class="note">${esc(b.note)}</span>` : ''}</div>` : ''}
    ${claimHtml(flags, 'bullet')}
    ${partial ? '' : `<div class="bact">
      ${dec.editing ? `<button type="button" class="btn sm primary" data-save-edit>Save edit</button>` : `<button type="button" class="btn sm ${state === 'accepted' ? 'primary' : ''}" data-accept aria-pressed="${state === 'accepted'}">${state === 'accepted' ? 'Accepted' : 'Accept'}</button>
      <button type="button" class="btn sm ${state === 'rejected' ? 'danger' : ''}" data-reject aria-pressed="${state === 'rejected'}">${state === 'rejected' ? 'Rejected' : 'Keep original'}</button>
      <button type="button" class="btn sm ghost" data-edit>Edit</button>`}
    </div>`}
  </article>`;
}
function renderCoverControls() {
  return `<div class="grid2 coverctl">
    <label class="field"><span>Tone</span><select id="tone">${Object.keys(TONES).map(t => `<option value="${t}" ${t === st.tone ? 'selected' : ''}>${t[0].toUpperCase() + t.slice(1)}</option>`).join('')}</select></label>
    <label class="field"><span>Anything to emphasize? (optional)</span><input id="extra" maxlength="300" value="${esc(st.extra)}" placeholder="e.g. I'm relocating to the area in March"></label>
  </div>`;
}
function renderCover(text, partial) {
  if (!text) return '';
  const words = text.split(/\s+/).filter(Boolean).length;
  const flags = partial ? [] : proseFlags(text, st.resumeText, liveClaims(st.results.cover && st.results.cover.claims, text));
  return `<div class="cover">
    ${claimHtml(flags, 'cover')}
    ${partial ? `<div class="paper streaming">${esc(text)}</div>` : `<label class="field"><span>Draft (edit freely, ${words} words)</span><textarea id="coverText" class="paper" rows="18">${esc(text)}</textarea></label>
    <div class="row end wrap"><button type="button" class="btn sm" data-copy-cover>Copy</button><button type="button" class="btn sm" data-cover-txt>Download .txt</button><button type="button" class="btn sm primary" data-cover-pdf>Download PDF</button></div>`}
  </div>`;
}
function renderInterview(d, partial) {
  if (!d || !(d.questions || []).length) return '';
  return `<ol class="qlist">${d.questions.map(q => `<li class="qcard">
    <div class="qh"><span class="badge ${q.type}">${q.type === 'gap' ? 'Gap' : q.type === 'role' ? 'Role' : 'Behavioral'}</span><h3>${esc(q.question)}</h3></div>
    ${q.why_asked ? `<p class="hint">Why they ask: ${esc(q.why_asked)}</p>` : ''}
    <dl class="star">${['situation', 'task', 'action', 'result'].map(s => `<div><dt>${s[0].toUpperCase()}<span>${s.slice(1)}</span></dt><dd>${esc(q.star && q.star[s])}</dd></div>`).join('')}</dl>
    ${q.source_bullet ? `<p class="src">From your resume: <q>${esc(q.source_bullet)}</q></p>` : ''}
  </li>`).join('')}</ol>${partial ? '' : `<div class="row end"><button type="button" class="btn sm" data-copy-interview>Copy all</button></div>`}`;
}
function interviewControls() {
  return `<label class="field inline"><span>Questions</span><select id="qcount">${[4, 6, 8, 10].map(n => `<option ${n === st.count ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
}
function partialData(task) {
  const raw = streaming[task]; if (!raw) return null;
  if (task === 'cover') return raw;
  const p = parsePartialJSON(raw); if (!p) return null;
  if (task === 'match') return validateMatch(p).value;
  if (task === 'bullets') return (Array.isArray(p.bullets) ? p.bullets : []).filter(b => b && b.id && b.rewritten).map(b => ({ ...b, keywords_used: Array.isArray(b.keywords_used) ? b.keywords_used : [] }));
  if (task === 'interview') return validateInterview(p).value;
}
function body(task) {
  const r = st.results[task];
  if (running[task]) {
    const d = partialData(task);
    return task === 'match' ? renderMatch(d, true) : task === 'bullets' ? renderBullets(d, true) : task === 'cover' ? renderCover(d, true) : renderInterview(d, true);
  }
  if (!r) {
    const e = errors[task];
    if (e && e.partial && task === 'cover') return renderCover(e.partial, true);
    return `<div class="empty"><p>${isDemo() ? 'Press <strong>Show example</strong> to see a pre-written result for the fictional sample.' : 'Paste a job post and your resume, then press <strong>Run with Grok</strong>.'}</p>${!getKey() && !isDemo() ? '<p class="hint">No API key yet? <button type="button" class="linkbtn" data-demo>Try the demo</button> to see what each tool produces.</p>' : ''}</div>`;
  }
  return task === 'match' ? renderMatch(r.data) : task === 'bullets' ? renderBullets(r.data) : task === 'cover' ? renderCover(r.text) : renderInterview(r.data);
}
function renderPanel(task) {
  const el = $('#panel-' + task); if (!el) return;
  if (task === 'export') return renderExport();
  const focusId = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
  el.innerHTML = header(task) + (task === 'cover' ? renderCoverControls() : task === 'interview' ? interviewControls() : '') + statusBox(task) + exampleTag(task) + `<div class="pbody">${body(task)}</div>`;
  if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus();
}
function decisionsList() {
  const r = st.results.bullets; if (!r) return [];
  return r.data.map(b => { const d = st.decisions[b.id] || {}; return { id: b.id, accepted: d.accepted === true, text: d.text != null ? d.text : b.rewritten, original: b.original }; });
}
function renderExport() {
  const dl = decisionsList(); const acc = dl.filter(d => d.accepted);
  const fromBuilder = st.resumeObj && st.resumeText === st.builderText;
  $('#panel-export').innerHTML = `<div class="ph"><div class="ph-t"><h2>Export</h2><p class="hint">Take your tailored resume and letter with you.</p></div></div>
  <div class="export">
    <div class="box"><h3>Tailored resume for Resume Builder</h3>
      <p>${st.results.bullets ? `<strong>${acc.length}</strong> of ${dl.length} rewritten bullets accepted.` : 'Run <em>Bullets</em> and accept the rewrites you like first.'} ${fromBuilder ? 'Your Resume Builder data is used as the base, so everything else stays exactly as it was.' : 'Your pasted resume is converted to a Resume Builder file (best effort, check the headings after opening it).'}</p>
      <div class="row wrap"><button type="button" class="btn primary sm" data-export-json ${st.resumeText ? '' : 'disabled'}>Download for Resume Builder (.json)</button><button type="button" class="btn sm" data-copy-bullets ${acc.length ? '' : 'disabled'}>Copy accepted bullets</button></div>
      <p class="hint">Then open <a href="https://bigo47025.github.io/resume-builder/">Resume Builder</a> → File → Open a backup (.json). This app never writes to Resume Builder's saved data.</p>
    </div>
    <div class="box"><h3>Cover letter</h3><p>${st.results.cover ? 'Download a real text PDF (US Letter) or copy the text.' : 'Run <em>Cover letter</em> first.'}</p>
      <div class="row wrap"><button type="button" class="btn sm primary" data-cover-pdf ${st.results.cover ? '' : 'disabled'}>Cover letter PDF</button><button type="button" class="btn sm" data-copy-cover ${st.results.cover ? '' : 'disabled'}>Copy text</button></div></div>
    <div class="box"><h3>Everything as Markdown</h3><p>Match analysis, bullets, letter and interview prep in one file.</p><div class="row wrap"><button type="button" class="btn sm" data-export-md ${Object.keys(st.results).length ? '' : 'disabled'}>Download report (.md)</button></div></div>
  </div>`;
}
function renderAll() { TASK_LIST.forEach(renderPanel); renderExport(); }

// ---------- text exports ----------
function matchText(d) {
  return [`Match score: ${d.score}/100`, d.summary, '', 'You already show:', ...d.matched_skills.map(m => `- ${m.skill}: "${m.evidence}"`), '', 'Gaps:', ...d.missing_skills.map(m => `- ${m.skill} (${m.importance === 'must' ? 'required' : 'nice to have'}): ${m.suggestion}`), '', 'Keywords to mirror: ' + d.keywords_to_mirror.join(', ')].join('\n');
}
function interviewText(d) {
  return d.questions.map((q, i) => `${i + 1}. ${q.question}\n   S: ${q.star.situation}\n   T: ${q.star.task}\n   A: ${q.star.action}\n   R: ${q.star.result}`).join('\n\n');
}
function coverTextNow() { const t = $('#coverText'); return (t ? t.value : st.results.cover && st.results.cover.text) || ''; }
function reportMd() {
  const r = st.results, out = ['# Career Coach report', ''];
  if (r.match) out.push('## Match analysis', '', matchText(r.match.data), '');
  if (r.bullets) out.push('## Tailored bullets', '', ...decisionsList().map(d => `- ${d.accepted ? d.text : d.original}${d.accepted ? '' : ' _(kept original)_'}`), '');
  if (r.cover) out.push('## Cover letter', '', coverTextNow(), '');
  if (r.interview) out.push('## Interview prep', '', interviewText(r.interview.data), '');
  return out.join('\n');
}

function applySafer(btn) {
  const area = btn.dataset.saferArea;
  const i = Number(btn.dataset.saferI) || 0;
  if (area === 'bullet') {
    const id = btn.closest('.bcard') && btn.closest('.bcard').dataset.bid;
    const b = id && st.results.bullets && st.results.bullets.data.find(x => x.id === id);
    if (!b) return;
    const d = st.decisions[id] || {};
    const text = d.text != null ? d.text : b.rewritten;
    const flags = flagsFor({ ...b, rewritten: text }, st.resumeText).filter(f => f.kind === 'stretch');
    const f = flags[i];
    if (!f || !f.safer) return;
    st.decisions[id] = { ...d, text: f.safer, editing: false, accepted: null };
    persist(); renderPanel('bullets'); renderExport(); toast('Replaced with safer wording');
    return;
  }
  if (area === 'match-summary' && st.results.match) {
    const d = st.results.match.data;
    const flags = proseFlags(d.summary, st.resumeText, liveClaims((st.results.match.claims || []).filter(c => c.id === 'summary'), d.summary));
    const f = flags[i];
    if (!f || !f.safer) return;
    d.summary = f.sentence && d.summary.includes(f.sentence) ? d.summary.replace(f.sentence, f.safer) : f.safer;
    st.results.match.claims = (st.results.match.claims || []).filter(c => c.id !== 'summary');
    persist(); renderPanel('match'); toast('Replaced with safer wording');
    return;
  }
  if (area === 'match-strength' && st.results.match) {
    const d = st.results.match.data;
    const si = Number(btn.dataset.saferS);
    const flags = proseFlags(d.strengths[si], st.resumeText, liveClaims((st.results.match.claims || []).filter(c => c.id === 'strength-' + si), d.strengths[si]));
    const f = flags[i];
    if (!f || !f.safer) return;
    d.strengths[si] = f.sentence && d.strengths[si].includes(f.sentence) ? d.strengths[si].replace(f.sentence, f.safer) : f.safer;
    st.results.match.claims = (st.results.match.claims || []).filter(c => c.id !== 'strength-' + si);
    persist(); renderPanel('match'); toast('Replaced with safer wording');
    return;
  }
  if (area === 'cover' && st.results.cover) {
    const text = st.results.cover.text || '';
    const flags = proseFlags(text, st.resumeText, liveClaims(st.results.cover.claims, text));
    const f = flags[i];
    if (!f || !f.safer) return;
    st.results.cover.text = f.sentence && text.includes(f.sentence) ? text.replace(f.sentence, f.safer) : f.safer;
    st.results.cover.claims = [];
    persist(); renderPanel('cover'); toast('Replaced with safer wording');
  }
}

// ---------- events ----------
function initEvents() {
  document.addEventListener('click', async e => {
    const t = e.target.closest('button, .chip'); if (!t) return;
    const card = t.closest('.bcard'); const id = card && card.dataset.bid;
    if (t.dataset.run) runTask(t.dataset.run);
    else if (t.dataset.stop) running[t.dataset.stop] && running[t.dataset.stop].abort();
    else if ('runall' in t.dataset) runAll();
    else if ('demo' in t.dataset) startDemo();
    else if (t.dataset.copy) copy(t.dataset.copy, `Copied "${t.dataset.copy}"`);
    else if ('copyMatch' in t.dataset) copy(matchText(st.results.match.data), 'Analysis copied');
    else if ('copyInterview' in t.dataset) copy(interviewText(st.results.interview.data), 'Interview prep copied');
    else if ('copyCover' in t.dataset) copy(coverTextNow(), 'Cover letter copied');
    else if ('coverTxt' in t.dataset) download(new Blob([coverTextNow()], { type: 'text/plain' }), `${slug(resumeObj().contact.name)}-cover-letter.txt`);
    else if ('coverPdf' in t.dataset) { try { download(await coverLetterPdf(coverTextNow(), resumeObj().contact.name), `${slug(resumeObj().contact.name)}-cover-letter.pdf`); toast('PDF downloaded'); } catch (err) { toast('PDF failed: ' + err.message); } }
    else if ('accept' in t.dataset || 'reject' in t.dataset) { const d = st.decisions[id] || {}; const want = 'accept' in t.dataset; d.accepted = d.accepted === want ? null : want; st.decisions[id] = d; persist(); renderPanel('bullets'); renderExport(); }
    else if ('edit' in t.dataset) { const b = st.results.bullets.data.find(x => x.id === id); st.decisions[id] = { ...(st.decisions[id] || {}), editing: true, text: (st.decisions[id] || {}).text ?? b.rewritten }; renderPanel('bullets'); const ta = document.querySelector(`[data-bid="${CSS.escape(id)}"] textarea`); ta && ta.focus(); }
    else if ('saveEdit' in t.dataset) { const ta = card.querySelector('textarea'); st.decisions[id] = { accepted: true, text: ta.value.trim(), editing: false }; persist(); renderPanel('bullets'); renderExport(); }
    else if ('acceptSafe' in t.dataset) { for (const b of st.results.bullets.data) { const d = st.decisions[b.id] || {}; const txt = d.text != null ? d.text : b.rewritten; if (d.accepted == null && !isBlocking(flagsFor({ ...b, rewritten: txt }, st.resumeText)) && txt !== b.original) st.decisions[b.id] = { ...d, accepted: true }; } persist(); renderPanel('bullets'); renderExport(); toast('Accepted every rewrite that was not flagged'); }
    else if (t.dataset.saferArea) applySafer(t);
    else if ('resetDec' in t.dataset) { st.decisions = {}; persist(); renderPanel('bullets'); renderExport(); }
    else if ('exportJson' in t.dataset) { const out = applyBullets(resumeObj(), decisionsList()); download(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), `${slug(out.contact.name)}-resume-tailored.json`); toast('Saved. Open it in Resume Builder → File → Open a backup'); }
    else if ('copyBullets' in t.dataset) copy(decisionsList().filter(d => d.accepted).map(d => '- ' + d.text).join('\n'), 'Accepted bullets copied');
    else if ('exportMd' in t.dataset) download(new Blob([reportMd()], { type: 'text/markdown' }), `${slug(resumeObj().contact.name)}-career-coach.md`);
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'tone') { st.tone = e.target.value; persist(); renderPanel('cover'); }
    if (e.target.id === 'qcount') { st.count = +e.target.value; persist(); renderPanel('interview'); }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'extra') { st.extra = e.target.value; persist(); const est = document.querySelector('[data-est="cover"]'); const x = estimate('cover'); if (est && x && !isDemo()) est.firstChild.textContent = estimateText('cover', x, false); }
    if (e.target.id === 'coverText' && st.results.cover) { st.results.cover.text = e.target.value; persist(); }
  });
}

// ---------- boot ----------
initKey(); initInputs(); initTabs(); initEvents();
inputsChanged();
loadPrompts().then(renderAll).catch(() => toast('Could not load the prompt files. Reload the page.'));
