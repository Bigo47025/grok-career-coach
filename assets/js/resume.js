// Resume import/export, compatible with Resume Builder's JSON (localStorage key "resume-builder:v1").
export const BUILDER_KEY = 'resume-builder:v1';
const BULLET_TYPES = ['experience', 'projects', 'volunteer', 'custom', 'education'];
const TITLE = { experience: ['role', 'org'], volunteer: ['role', 'org'], projects: ['name', 'role'], education: ['degree', 'school'], custom: ['title', 'subtitle'] };
const s = v => (typeof v === 'string' ? v : v == null ? '' : String(v));

export function isBuilderResume(o) {
  return !!o && typeof o === 'object' && Array.isArray(o.sections) && typeof o.contact === 'object';
}

// Plain text version sent to the model.
export function builderToText(r) {
  const lines = [];
  const c = r.contact || {};
  if (c.name) lines.push(s(c.name));
  if (c.headline) lines.push(s(c.headline));
  const contactBits = ['location', 'website', 'linkedin', 'github'].map(k => s(c[k])).filter(Boolean);
  if (contactBits.length) lines.push(contactBits.join(' | '));
  if (r.summary) lines.push('', 'SUMMARY', s(r.summary));
  for (const sec of r.sections || []) {
    if (!sec || sec.hidden) continue;
    lines.push('', s(sec.title || sec.type).toUpperCase());
    for (const it of sec.items || []) {
      if (sec.type === 'skills' || sec.type === 'languages') { lines.push(`${s(it.name)}: ${s(it.value || it.level)}`); continue; }
      if (sec.type === 'certifications') { lines.push([it.name, it.issuer, it.date].map(s).filter(Boolean).join(', ')); continue; }
      const [a, b] = TITLE[sec.type] || ['title', 'subtitle'];
      const dates = [s(it.start), it.current ? 'Present' : s(it.end || it.date)].filter(Boolean).join(' - ');
      lines.push([s(it[a]), s(it[b]), s(it.location), dates].filter(Boolean).join(' | '));
      for (const bl of it.bullets || []) if (s(bl).trim()) lines.push('- ' + s(bl).trim());
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Every non-empty bullet, with a stable id ("s<section>-i<item>-b<bullet>") that maps back into the resume object.
export function extractBullets(r) {
  const out = [];
  (r.sections || []).forEach((sec, si) => {
    if (!sec || sec.hidden || !BULLET_TYPES.includes(sec.type)) return;
    (sec.items || []).forEach((it, ii) => {
      const [a, b] = TITLE[sec.type] || ['title', 'subtitle'];
      const context = [s(it[a]), s(it[b])].filter(Boolean).join(', ');
      (it.bullets || []).forEach((text, bi) => { if (s(text).trim()) out.push({ id: `s${si}-i${ii}-b${bi}`, text: s(text).trim(), context, section: s(sec.title || sec.type) }); });
    });
  });
  return out;
}

const BULLET_RE = /^\s*(?:[-*•▪◦·‣●○–]|\d+[.)])\s+/;
const HEADINGS = [
  ['experience', /^(work |professional |relevant )?(experience|employment|work history)$/i],
  ['education', /^education( and training)?$/i],
  ['skills', /^(technical |core )?(skills|competencies|tools)( and tools)?$/i],
  ['projects', /^projects?$/i],
  ['volunteer', /^volunteer(ing| experience| work)?$/i],
  ['certifications', /^(certifications?|licenses?( and certifications)?)$/i],
];
const headingType = line => {
  const t = line.replace(/[:\s]+$/, '').trim();
  for (const [type, re] of HEADINGS) if (re.test(t)) return type;
  if (/^(professional summary|summary|profile|objective|about( me)?)$/i.test(t)) return 'summary';
  if (t.length > 2 && t.length < 40 && t === t.toUpperCase() && /[A-Z]/.test(t) && !/\d{4}/.test(t)) return 'custom';
  return null;
};

// Turn pasted or PDF-extracted text into a Resume Builder object (best effort: bullets need a leading -, •, * or 1.).
export function textToBuilder(text) {
  const lines = s(text).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\s+$/, ''));
  const r = { v: 1, contact: { name: '', headline: '', email: '', phone: '', location: '', website: '', linkedin: '', github: '' }, summary: '', sections: [], settings: {} };
  let sec = null, item = null, mode = 'top', n = 0;
  const id = () => 'imp' + (n++).toString(36);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const h = BULLET_RE.test(line) ? null : headingType(line);
    if (h === 'summary') { mode = 'summary'; sec = null; continue; }
    if (h) {
      mode = 'section';
      const type = h === 'custom' ? 'custom' : h;
      sec = { id: id(), type, title: line.replace(/[:\s]+$/, ''), hidden: false, items: [] };
      r.sections.push(sec); item = null; continue;
    }
    if (mode === 'top') { if (!r.contact.name) r.contact.name = line; else if (!r.contact.headline && line.length < 80 && !/@|\d{3}/.test(line)) r.contact.headline = line; continue; }
    if (mode === 'summary') { r.summary += (r.summary ? ' ' : '') + line.replace(BULLET_RE, ''); continue; }
    if (sec.type === 'skills') { const [k, ...v] = line.replace(BULLET_RE, '').split(':'); sec.items.push(v.length ? { id: id(), name: k.trim(), value: v.join(':').trim() } : { id: id(), name: '', value: k.trim() }); continue; }
    if (sec.type === 'certifications') { sec.items.push({ id: id(), name: line.replace(BULLET_RE, ''), issuer: '', date: '' }); continue; }
    const [a] = TITLE[sec.type] || ['title'];
    if (BULLET_RE.test(line)) {
      if (!item) { item = { id: id(), [a]: '', bullets: [] }; sec.items.push(item); }
      item.bullets.push(line.replace(BULLET_RE, ''));
    } else if (item && !item.bullets.length && item[a]) {
      // second header line (company, dates) before any bullet
      const b = (TITLE[sec.type] || [])[1] || 'subtitle';
      item[b] = item[b] ? item[b] + ' | ' + line : line;
    } else {
      item = { id: id(), [a]: line, bullets: [] }; sec.items.push(item);
    }
  }
  return r;
}

// Apply accepted rewrites. Returns a deep copy; the input is never mutated.
export function applyBullets(r, decisions) {
  const out = JSON.parse(JSON.stringify(r));
  for (const d of decisions) {
    if (!d.accepted) continue;
    const m = /^s(\d+)-i(\d+)-b(\d+)$/.exec(d.id); if (!m) continue;
    const sec = out.sections[+m[1]]; const it = sec && sec.items && sec.items[+m[2]];
    if (it && Array.isArray(it.bullets) && +m[3] < it.bullets.length) it.bullets[+m[3]] = d.text;
  }
  return out;
}

// Parse a file the user opened: Resume Builder JSON, or our own export.
export function parseResumeJSON(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error('That file is not valid JSON'); }
  if (o && o.resume && isBuilderResume(o.resume)) o = o.resume;
  if (!isBuilderResume(o)) throw new Error('That JSON is not a Resume Builder file');
  return o;
}
