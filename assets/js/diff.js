// Word-level diff (LCS) for the side-by-side bullet view, plus a simple "new facts" guard.
export function tokenize(s) { return String(s || '').split(/(\s+)/).filter(t => t !== ''); }
export function wordDiff(a, b) {
  const A = tokenize(a), B = tokenize(b);
  const n = A.length, m = B.length;
  const key = t => t.toLowerCase().replace(/[.,;:!?()"']/g, '');
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = key(A[i]) === key(B[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = []; let i = 0, j = 0;
  const push = (type, text) => { const l = out[out.length - 1]; if (l && l.type === type) l.text += text; else out.push({ type, text }); };
  while (i < n && j < m) {
    if (key(A[i]) === key(B[j])) { push('same', B[j]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) push('del', A[i++]);
    else push('add', B[j++]);
  }
  while (i < n) push('del', A[i++]);
  while (j < m) push('add', B[j++]);
  return out;
}
// Numbers (and percentages / money) in the rewrite that never appear in the original or the rest of the resume.
export function newNumbers(original, rewritten, resumeText = '') {
  const nums = s => (String(s).match(/\$?\d[\d,.]*%?k?/gi) || []).map(x => x.replace(/[,.]$/, '').replace(/,/g, '').toLowerCase());
  const known = new Set([...nums(original), ...nums(resumeText)]);
  return [...new Set(nums(rewritten))].filter(x => !known.has(x));
}
