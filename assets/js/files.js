// File helpers: PDF text extraction (pdf.js, loaded on demand), downloads, and the cover letter PDF (pdfmake).
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const slug = s => String(s || 'my').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my';

let pdfjs = null;
export async function pdfToText(file) {
  if (!pdfjs) {
    pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    // Rebuild lines from text items using their y position.
    let lastY = null, line = '', lines = [];
    for (const it of tc.items) {
      const y = Math.round(it.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; }
      line += it.str; if (it.hasEOL) { lines.push(line); line = ''; lastY = null; continue; }
      lastY = y;
    }
    if (line) lines.push(line);
    pages.push(lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'));
  }
  return pages.join('\n\n');
}

const fontCache = {};
async function interVfs() {
  if (fontCache.v) return fontCache.v;
  const vfs = {};
  const b64 = buf => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  await Promise.all(['Regular', 'Bold', 'Italic', 'BoldItalic'].map(async v => {
    const r = await fetch(new URL(`../vendor/fonts/Inter-${v}.ttf`, import.meta.url)); if (!r.ok) throw new Error('font ' + r.status);
    vfs[`Inter-${v}.ttf`] = b64(await r.arrayBuffer());
  }));
  return (fontCache.v = vfs);
}
// A real text PDF (selectable, searchable), US Letter.
export async function coverLetterPdf(text, name) {
  if (!window.pdfMake) throw new Error('PDF library not loaded');
  const vfs = await interVfs();
  const fonts = { Inter: { normal: 'Inter-Regular.ttf', bold: 'Inter-Bold.ttf', italics: 'Inter-Italic.ttf', bolditalics: 'Inter-BoldItalic.ttf' } };
  const paras = String(text).trim().split(/\n\s*\n/).map(p => ({ text: p.replace(/\s*\n\s*/g, ' '), margin: [0, 0, 0, 10] }));
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const dd = {
    pageSize: 'LETTER', pageMargins: [72, 72, 72, 72],
    info: { title: `${name || 'Cover letter'} - cover letter`, author: name || '', creator: 'Career Coach' },
    defaultStyle: { font: 'Inter', fontSize: 11, lineHeight: 1.35, color: '#111827' },
    content: [
      ...(name ? [{ text: name, bold: true, fontSize: 16, margin: [0, 0, 0, 2] }] : []),
      { text: date, color: '#4b5563', margin: [0, 0, 0, 22] },
      ...paras,
    ],
  };
  const pdf = window.pdfMake.createPdf(dd, null, fonts, vfs);
  return new Promise(res => pdf.getBlob(res));
}
