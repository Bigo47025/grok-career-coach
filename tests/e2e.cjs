// End-to-end checks in headless Chrome with api.x.ai mocked by request interception (no real key, no cost).
// Usage: node tests/e2e.cjs [baseUrl] [outDir]
// Needs puppeteer-core (npm i --no-save puppeteer-core), Chrome, and poppler-utils (pdftotext) for the PDF checks.
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const base = (process.argv[2] || 'http://127.0.0.1:8080/').replace(/\/?$/, '/');
const out = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'coach-e2e-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FAKE_KEY = 'xai-' + 'TESTKEY0123456789abcdefghijklmnopqrstuvwxyz';
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${c ? '' : '  ' + extra}`); };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*' };
const sse = (text, usage = { input_tokens: 1800, output_tokens: 700, cost_in_usd_ticks: 40000000 }) => {
  const parts = text.match(/[\s\S]{1,40}/g) || [];
  return parts.map((d, i) => `event: response.output_text.delta\ndata: ${JSON.stringify({ type: 'response.output_text.delta', sequence_number: i + 2, delta: d })}\n\n`).join('')
    + `event: response.completed\ndata: ${JSON.stringify({ type: 'response.completed', response: { status: 'completed', usage } })}\n\n`;
};
const MATCH = { score: 81, summary: 'Mocked summary for the test.', matched_skills: [{ skill: 'Excel', evidence: 'Built weekly KPI reports in Excel' }], missing_skills: [{ skill: 'Tableau', importance: 'must', suggestion: 'Add it if true.' }], keywords_to_mirror: ['KPI reporting'], strengths: ['Clear reporting'], risks: ['No Tableau'] };
const JOB = 'Data Analyst at Example Logistics (fictional). We need someone to build KPI reports in Excel and Tableau, clean CRM data, and present insights to managers weekly. 2+ years of analytics experience.';
const RESUME = 'Sam Sample\nData Analyst\n\nEXPERIENCE\nAnalyst | Example Co | 2021 - Present\n- Built weekly KPI reports in Excel for 4 teams\n- Cleaned CRM data before each quarterly review\n\nSKILLS\nTools: Excel, SQL';

(async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
  const problems = [], foreign = [], apiCalls = [];
  let mock = null; // (req) => {status, headers, body} | 'fail' | {delay}
  const page = await browser.newPage();
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());
  await page.setRequestInterception(true);
  page.on('request', async req => {
    const u = req.url();
    if (u.startsWith('https://api.x.ai/')) {
      if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: CORS, body: '' });
      apiCalls.push({ url: u, headers: req.headers(), body: JSON.parse(req.postData() || '{}') });
      const m = mock ? mock(req) : { status: 500, body: 'no mock' };
      if (m === 'fail') return req.abort('internetdisconnected');
      if (m.delay) await sleep(m.delay);
      try { return await req.respond({ status: m.status || 200, headers: { ...CORS, ...(m.headers || {}) }, contentType: m.contentType || 'text/event-stream', body: m.body }); } catch { return; }
    }
    if (!u.startsWith(base) && !/^(data|blob):/.test(u)) { foreign.push(u); return req.abort(); }
    req.continue();
  });
  await page.setViewport({ width: 1400, height: 900 });
  const dl = path.join(out, 'downloads'); fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
  const cdp = await page.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  const waitDownload = async (ext, before) => { for (let i = 0; i < 100; i++) { const f = fs.readdirSync(dl).filter(n => n.endsWith(ext) && !before.includes(n)); if (f.length && !fs.readdirSync(dl).some(n => n.endsWith('.crdownload'))) return path.join(dl, f[0]); await sleep(100); } return null; };
  const text = sel => page.$eval(sel, e => e.innerText).catch(() => '');
  const click = async sel => { await page.waitForSelector(sel, { visible: true, timeout: 5000 }); await page.click(sel); };
  const tab = async t => click('#tab-' + t);
  const waitIdle = async t => page.waitForFunction(t => !document.querySelector(`[data-stop="${t}"]`), { timeout: 15000 }, t);

  const res = await page.goto(base, { waitUntil: 'networkidle0' });
  ok(res.status() === 200, 'page returns HTTP 200');
  await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle0' });
  ok((await text('footer')).includes('Unofficial fan project, not affiliated with xAI or Grok.'), 'footer carries the unofficial disclaimer');
  ok(await page.$$eval('footer a', as => ['resume-builder', 'cover-letter-builder', 'job-application-tracker', 'job-finder-extension', 'job-post-decoder', 'interview-prep-cards'].every(r => as.some(a => a.href.includes('/' + r + '/')))), 'footer links all six career tools');
  ok(await page.$eval('meta[property="og:image"]', m => m.content.endsWith('/docs/social-preview.png')), 'Open Graph image is set');

  // no key -> clear message, no request
  await click('[data-run="match"]'); await sleep(200);
  ok((await text('#panel-match')).includes('Paste a job post first'), 'running with no inputs asks for a job post');
  await page.$eval('#job', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, JOB);
  await page.$eval('#resume', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, RESUME);
  await sleep(400);
  ok((await text('#resInfo')).includes('Found 2 bullets'), 'pasted resume: bullets detected');
  ok(/≈ [\d.]+k? tokens in .* about \$0\.\d+ with grok-4\.3/.test(await text('[data-est="match"]')), 'token and cost estimate shown before sending', await text('[data-est="match"]'));
  await click('[data-run="match"]'); await sleep(300);
  ok((await text('#panel-match')).includes('API key problem') && apiCalls.length === 0, 'no key: friendly error and nothing is sent');

  // key handling
  await page.click('#keyInput'); await page.type('#keyInput', 'sk-wrong'); await page.click('#keySave'); await sleep(150);
  ok(!(await page.evaluate(() => localStorage.getItem('grok-career-coach:xai-key'))), 'a non-xAI key is rejected');
  await page.$eval('#keyInput', e => { e.value = ''; }); await page.type('#keyInput', FAKE_KEY); await page.click('#keySave'); await sleep(150);
  ok(await page.evaluate(k => localStorage.getItem('grok-career-coach:xai-key') === k, FAKE_KEY), 'key saved to localStorage only');
  ok((await page.$eval('#keyInput', e => e.value)).startsWith('••••'), 'saved key is masked in the field');
  ok((await text('#keyState')) === 'Saved in this browser', 'key status pill updates');

  // mocked successful stream: match
  mock = () => ({ body: sse(JSON.stringify(MATCH)) });
  await click('[data-run="match"]'); await waitIdle('match');
  const call = apiCalls[apiCalls.length - 1];
  ok(call.url === 'https://api.x.ai/v1/responses', 'calls the xAI Responses API endpoint');
  ok(call.headers.authorization === 'Bearer ' + FAKE_KEY, 'sends the key as a bearer token');
  ok(call.body.model === 'grok-4.3' && call.body.stream === true && call.body.store === false, 'body: default model, streaming, store=false');
  ok(call.body.text && call.body.text.format.type === 'json_schema' && call.body.text.format.schema.required.includes('score'), 'body: structured output JSON schema attached');
  ok(call.body.input[0].role === 'system' && /Never invent experience/.test(call.body.input[0].content), 'body: honesty system prompt');
  ok(call.body.input[1].content.includes('KPI reports') && call.body.input[1].content.includes('Example Logistics'), 'body: job and resume included');
  const m = await text('#panel-match');
  ok(m.includes('81') && m.includes('Mocked summary') && m.includes('Tableau') && m.includes('KPI reporting'), 'match dashboard renders the streamed JSON');
  ok(m.includes('cost $0.004'), 'actual usage and cost from the API are shown', m.slice(0, 300));
  ok(!m.includes('Example output'), 'real results are not labeled as examples');

  // bullets with an invented number -> red flag
  mock = req => { const ids = [...req.postData().matchAll(/(s\d+-i\d+-b\d+):/g)].map(x => x[1]); return { body: sse(JSON.stringify({ bullets: [
    { id: ids[0], rewritten: 'Delivered weekly KPI reporting in Excel for 4 teams', keywords_used: ['KPI reporting'], changed_facts: false, note: 'Mirrored the job.' },
    { id: ids[1], rewritten: 'Cleaned CRM data for 12 quarterly reviews, improving accuracy 30%', keywords_used: ['CRM data'], changed_facts: true, note: 'Added numbers.' } ] })) }; };
  await tab('bullets'); await click('[data-run="bullets"]'); await waitIdle('bullets');
  const bt = await text('#panel-bullets');
  ok(bt.includes('Delivered weekly KPI reporting'), 'tailored bullets render side by side');
  ok(await page.$$eval('#panel-bullets mark.add', ms => ms.length > 0) && await page.$$eval('#panel-bullets mark.del', ms => ms.length > 0), 'word diff highlights additions and deletions');
  ok(bt.includes('New number not in your resume: 12, 30%') && bt.includes('Model says a fact changed'), 'invented numbers and model-reported fact changes are flagged');
  ok(bt.includes('Never invents experience'), 'never-invent warning shown');
  await click('[data-accept-safe]'); await sleep(150);
  ok((await text('#accCount')) === '1 of 2 accepted', '"Accept all unflagged" skips the flagged rewrite');
  const editBtn = await page.$$('.bcard [data-edit]'); await editBtn[editBtn.length - 1].click(); await sleep(100);
  await page.$eval('.bcard textarea', e => { e.value = 'Cleaned CRM data before each quarterly review for managers'; }); await click('[data-save-edit]'); await sleep(100);
  ok((await text('#accCount')) === '2 of 2 accepted', 'editing a rewrite accepts your version');

  // cover letter streaming text + PDF
  mock = () => ({ body: sse('Dear hiring team,\n\nI build KPI reports in Excel for 4 teams.\n\nThank you,\nSam Sample') });
  await tab('cover'); await page.select('#tone', 'formal'); await click('[data-run="cover"]'); await waitIdle('cover');
  ok(apiCalls[apiCalls.length - 1].body.input[1].content.includes('formal and polished') && !apiCalls[apiCalls.length - 1].body.text, 'cover letter: tone sent, plain text output');
  ok((await page.$eval('#coverText', e => e.value)).includes('KPI reports in Excel'), 'cover letter draft is editable');
  let before = fs.readdirSync(dl); await click('#panel-cover [data-cover-pdf]'); let f = await waitDownload('.pdf', before);
  let pdfText = f ? execFileSync('pdftotext', [f, '-'], { encoding: 'utf8' }) : '';
  ok(f && pdfText.includes('Sam Sample') && pdfText.includes('KPI reports in Excel'), 'cover letter downloads as a real text PDF');
  const coverPdf = f;

  // interview
  mock = () => ({ body: sse(JSON.stringify({ questions: [{ question: 'Tell me about your KPI reports.', type: 'behavioral', why_asked: 'Core duty.', star: { situation: 'Teams needed numbers', task: 'Report weekly', action: 'Built Excel reports', result: '4 teams served' }, source_bullet: 'Built weekly KPI reports in Excel for 4 teams' }] })) });
  await tab('interview'); await click('[data-run="interview"]'); await waitIdle('interview');
  ok((await text('#panel-interview')).includes('Tell me about your KPI reports.') && (await page.$$('.qcard')).length === 1, 'interview questions render with STAR outline');

  // export JSON for Resume Builder
  await tab('export'); before = fs.readdirSync(dl); await click('[data-export-json]'); f = await waitDownload('.json', before);
  const exp = f ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  ok(exp && Array.isArray(exp.sections) && exp.contact.name === 'Sam Sample' && exp.sections.find(s => s.type === 'experience').items[0].bullets[0] === 'Delivered weekly KPI reporting in Excel for 4 teams', 'Resume Builder JSON export contains accepted bullets');
  before = fs.readdirSync(dl); await click('[data-export-md]'); f = await waitDownload('.md', before);
  ok(f && /## Match analysis[\s\S]*## Tailored bullets[\s\S]*## Cover letter[\s\S]*## Interview prep/.test(fs.readFileSync(f, 'utf8')), 'Markdown report has all four sections');

  // Local stretch check: one request, quote + safer wording, accept-all skips it.
  const beforeStretch = apiCalls.length;
  mock = req => { const ids = [...req.postData().matchAll(/(s\d+-i\d+-b\d+):/g)].map(x => x[1]); return { body: sse(JSON.stringify({ bullets: [
    { id: ids[0], rewritten: 'Presented weekly KPI reports in Excel to managers', keywords_used: [], changed_facts: false, note: 'Mirrored presenting.' },
    { id: ids[1], rewritten: 'Cleaned and prepared CRM data before each quarterly review', keywords_used: [], changed_facts: false, note: '' },
  ] })) }; };
  await tab('bullets');
  ok(/claim check off \(about \$/.test(await text('[data-est="bullets"]')), 'estimate shows the extra cost while the claim check is off', await text('[data-est="bullets"]'));
  await click('[data-run="bullets"]'); await waitIdle('bullets');
  ok(apiCalls.length === beforeStretch + 1, 'local stretch check does not add an API call', String(apiCalls.length - beforeStretch));
  let claim = await page.$eval('#panel-bullets .claim', el => el.innerText).catch(() => '');
  ok(/does not say you presented/i.test(claim) && /From your resume/i.test(claim) && /Built weekly KPI reports in Excel for 4 teams/.test(claim), 'stretch flag explains why and quotes the resume', claim);
  ok(claim.includes('Use safer wording'), 'stretch flag offers safer wording');
  await click('[data-accept-safe]'); await sleep(150);
  ok((await text('#accCount')) === '1 of 2 accepted', 'accept all skips the stretched bullet');
  await click('#panel-bullets [data-safer-area="bullet"]'); await sleep(150);
  ok(!/\bpresented\b/i.test(await page.$eval('#panel-bullets .bcard', el => el.innerText)), 'safer wording removes the stretched verb');

  // Optional second pass: a subtle stretch the local list does not catch.
  await page.click('#verifyToggle'); await sleep(200);
  ok(/includes a claim check \(about \$/.test(await text('[data-est="bullets"]')), 'estimate includes the claim check when it is on', await text('[data-est="bullets"]'));
  const beforeVerify = apiCalls.length;
  mock = req => {
    const body = JSON.parse(req.postData());
    if (body.text && body.text.format && body.text.format.name === 'claim_check') {
      const ids = [...body.input[1].content.matchAll(/^(s\d+-i\d+-b\d+):/gm)].map(m => m[1]);
      return { body: sse(JSON.stringify({ claims: ids.map((id, n) => ({ id, verdict: n === 0 ? 'stretched' : 'supported', quote: 'Built weekly KPI reports in Excel for 4 teams', why: 'The resume lists the reports. It does not say managers used them to plan the week.', safer: 'Built weekly KPI reports in Excel for 4 teams.' })) })) };
    }
    const ids = [...req.postData().matchAll(/(s\d+-i\d+-b\d+):/g)].map(x => x[1]);
    return { body: sse(JSON.stringify({ bullets: [
      { id: ids[0], rewritten: 'Built weekly KPI reports in Excel for 4 teams, which managers used to plan the week.', keywords_used: [], changed_facts: false, note: '' },
      { id: ids[1], rewritten: 'Cleaned and prepared CRM data before each quarterly review.', keywords_used: [], changed_facts: false, note: '' },
    ] })) };
  };
  await click('[data-run="bullets"]'); await waitIdle('bullets');
  ok(apiCalls.length === beforeVerify + 2, 'claim check sends a second request', String(apiCalls.length - beforeVerify));
  const second = apiCalls[apiCalls.length - 1];
  ok(second.body.text.format.name === 'claim_check' && second.body.temperature === 0 && second.body.store === false, 'second request is the claim check');
  claim = await page.$eval('#panel-bullets .claim', el => el.innerText).catch(() => '');
  ok(claim.includes('Stretched claim') && claim.includes('does not say managers used them') && claim.includes('Built weekly KPI reports in Excel for 4 teams'), 'second pass shows why and the resume quote', claim);
  await click('[data-accept-safe]'); await sleep(150);
  ok((await text('#accCount')) === '1 of 2 accepted', 'accept all skips a stretch found by the second pass');
  await page.click('#verifyToggle'); await sleep(100);

  // Prose surfaces, still with the local check only.
  mock = () => ({ body: sse('I presented the weekly KPI reports to managers.\n\nThank you,\nSam Sample') });
  await tab('cover'); await click('[data-run="cover"]'); await waitIdle('cover');
  claim = await page.$eval('#panel-cover .claim', el => el.innerText).catch(() => '');
  ok(/does not say you presented/i.test(claim) && /Built weekly KPI reports/.test(claim), 'cover letter flags a presentation the resume does not state', claim);
  await click('#panel-cover [data-safer-area="cover"]'); await sleep(150);
  ok(!/\bpresented\b/i.test(await page.$eval('#coverText', el => el.value)), 'cover safer wording drops the stretch');
  mock = () => ({ body: sse(JSON.stringify({ ...MATCH, summary: 'Sam presented the weekly KPI reports to managers.' })) });
  await tab('match'); await click('[data-run="match"]'); await waitIdle('match');
  claim = await page.$eval('#panel-match .claim', el => el.innerText).catch(() => '');
  ok(/does not say you presented/i.test(claim) && /Built weekly KPI reports/.test(claim), 'match summary flags a presentation the resume does not state', claim);
  mock = () => ({ body: sse(JSON.stringify(MATCH)) });
  await click('[data-run="match"]'); await waitIdle('match');

  // error states
  const errCase = async (name, mk, expect) => { mock = mk; await tab('match'); await click('[data-run="match"]'); await waitIdle('match'); const t = await text('#panel-match .status'); ok(t.includes(expect), name, t); };
  await errCase('bad key (HTTP 400 from xAI) shows key error', () => ({ status: 400, contentType: 'application/json', body: '{"code":"invalid-argument","error":"Incorrect API key provided."}' }), 'API key problem');
  await errCase('HTTP 429 shows rate limit with retry time', () => ({ status: 429, contentType: 'application/json', headers: { 'retry-after': '30' }, body: '{"error":"rate"}' }), 'Try again in 30s');
  await errCase('network failure shows network error', () => 'fail', 'Network problem');
  await errCase('server 503 shows server error', () => ({ status: 503, contentType: 'text/plain', body: 'down' }), 'xAI server error');
  await errCase('malformed JSON reply shows unexpected reply', () => ({ body: sse('this is not json') }), 'Unexpected reply');
  ok((await text('#panel-match')).includes('Mocked summary'), 'previous good result is kept after an error');
  // stop button
  mock = () => ({ delay: 3000, body: sse(JSON.stringify(MATCH)) });
  await click('[data-run="match"]'); await page.waitForSelector('[data-stop="match"]'); await sleep(200); await click('[data-stop="match"]'); await waitIdle('match');
  ok((await text('#panel-match .status')).includes('Stopped'), 'stop button cancels a request in flight');

  // key never leaves except to api.x.ai, never in saved state
  ok(apiCalls.every(c => c.url.startsWith('https://api.x.ai/')) && foreign.length === 0, 'no request goes anywhere except this site and api.x.ai', foreign.join(' '));
  ok(!(await page.evaluate(k => (localStorage.getItem('grok-career-coach:v1') || '').includes(k), FAKE_KEY)), 'key is not stored in the app state');
  await page.click('#keyForget'); await sleep(100);
  ok(!(await page.evaluate(() => localStorage.getItem('grok-career-coach:xai-key'))) && (await text('#keyState')) === 'No key', 'Forget key deletes it');

  // imports: PDF, TXT, Resume Builder localStorage and JSON file
  const up = await page.$('#resFile'); await up.uploadFile(coverPdf); await sleep(1500);
  ok((await page.$eval('#resume', e => e.value)).includes('KPI reports in Excel'), 'PDF upload extracts text with pdf.js');
  const txt = path.join(out, 'resume.txt'); fs.writeFileSync(txt, RESUME); await up.uploadFile(txt); await sleep(400);
  ok((await page.$eval('#resume', e => e.value)).startsWith('Sam Sample'), '.txt upload loads the resume');
  await page.evaluate(() => localStorage.setItem('resume-builder:v1', JSON.stringify({ v: 1, contact: { name: 'Riley Builder' }, summary: 'x', sections: [{ type: 'experience', title: 'Experience', items: [{ role: 'Planner', org: 'Demo Co', bullets: ['Planned routes', 'Cut idle time'] }] }] })));
  const rbBefore = await page.evaluate(() => localStorage.getItem('resume-builder:v1'));
  await click('#resBuilder'); await sleep(300);
  ok((await page.$eval('#resume', e => e.value)).startsWith('Riley Builder') && (await text('#resInfo')).includes('from your Resume Builder data'), 'reads Resume Builder data on the same site');
  ok((await page.evaluate(() => localStorage.getItem('resume-builder:v1'))) === rbBefore, 'Resume Builder data is left untouched (read-only)');
  const jf = path.join(out, 'rb.json'); fs.writeFileSync(jf, JSON.stringify(exp)); await (await page.$('#resJson')).uploadFile(jf); await sleep(300);
  ok((await page.$eval('#resume', e => e.value)).includes('Delivered weekly KPI reporting'), 'opens a Resume Builder .json file');

  // demo mode
  apiCalls.length = 0;
  await click('#demoBtn'); await waitIdle('match');
  const dm = await text('#panel-match');
  ok(!(await page.$eval('#demoBanner', e => e.hidden)) && dm.includes('EXAMPLE OUTPUT') && dm.includes('74'), 'demo: labeled example output with a score');
  for (const t of ['bullets', 'cover', 'interview']) { await tab(t); await click(`[data-run="${t}"]`); await waitIdle(t); }
  ok((await page.$$('.bcard')).length === 6 && (await page.$$('.qcard')).length === 6 && (await page.$eval('#coverText', e => e.value)).includes('Jordan Example'), 'demo: all four tools show example output');
  ok(apiCalls.length === 0, 'demo mode makes no API calls');
  await tab('bullets');
  const demoClaim = await page.$eval('#panel-bullets .claim', el => el.innerText).catch(() => '');
  ok((await text('#panel-bullets')).includes('EXAMPLE OUTPUT') && /presented to leadership/i.test(demoClaim) && /for the leadership team/i.test(demoClaim), 'demo: labeled example catches the leadership stretch and quotes the resume', demoClaim);
  ok(demoClaim.includes('Use safer wording'), 'demo: safer wording is offered for the stretch');
  await click('[data-accept-safe]'); await sleep(150);
  ok((await text('#accCount')) === '5 of 6 accepted', 'demo: accept all skips the stretched bullet');
  await click('#panel-bullets [data-safer-area="bullet"]'); await sleep(150);
  const demoTailored = await page.$$eval('.bcard', els => { const card = els.find(e => /leadership/i.test(e.innerText)); const side = card && card.querySelectorAll('.bside p')[1]; return side ? side.innerText : ''; });
  ok(!/\bpresented\b/i.test(demoTailored) && /for the leadership team/i.test(demoTailored), 'demo: safer wording drops presented and keeps the supported audience', demoTailored);
  await page.screenshot({ path: path.join(out, 'desktop-demo.png') });

  // phone
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.reload({ waitUntil: 'networkidle0' }); await click('#demoBtn'); await waitIdle('match');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'phone: no horizontal scrolling');
  ok((await text('#panel-match')).includes('74'), 'phone: demo works');
  await page.screenshot({ path: path.join(out, 'phone.png') });

  ok(problems.length === 0, 'no console errors or page errors', problems.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed  (artifacts: ${out})`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
