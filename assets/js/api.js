// Streaming client for the xAI Responses API. The key goes only to API_URL, straight from the browser.
import { createSSEParser, interpretEvent } from './sse.js';
export const API_URL = 'https://api.x.ai/v1/responses';

export class ApiError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra); }
}

export function classifyError(status, bodyText = '', headers = {}) {
  let msg = '';
  try { const j = JSON.parse(bodyText); msg = j.error && j.error.message ? j.error.message : (typeof j.error === 'string' ? j.error : j.message || ''); } catch { msg = String(bodyText || '').slice(0, 200); }
  const retryAfter = headers['retry-after'] ? Number(headers['retry-after']) : null;
  if (status === 401 || status === 403 || (status === 400 && /api key|apikey|unauthor|credential/i.test(msg)))
    return new ApiError('auth', 'xAI did not accept this API key. Check that you copied the whole key from console.x.ai and that it has credits.', { status, detail: msg });
  if (status === 429)
    return new ApiError('rate', `Rate limit or spending limit reached at xAI.${retryAfter ? ` Try again in ${retryAfter}s.` : ' Wait a minute and try again.'}`, { status, detail: msg, retryAfter });
  if (status === 404 || (status === 400 && /model/i.test(msg)))
    return new ApiError('model', `This model is not available to your key. Pick another model in Settings. (${msg || status})`, { status, detail: msg });
  if (status === 413) return new ApiError('size', 'The job post and resume are too long. Trim them and try again.', { status });
  if (status >= 500) return new ApiError('server', `xAI had a server problem (HTTP ${status}). Try again shortly.`, { status, detail: msg });
  return new ApiError('http', `Request failed (HTTP ${status})${msg ? ': ' + msg : ''}`, { status, detail: msg });
}

// Streams one request. onDelta(textSoFar, chunk) fires for answer text, onThinking(chunk) for reasoning summary text.
// Times out if nothing arrives for idleMs, or the whole call takes longer than totalMs.
export async function streamResponse({ key, body, signal, onDelta = () => {}, onThinking = () => {}, idleMs = 45000, totalMs = 180000, fetchImpl = globalThis.fetch }) {
  if (!key) throw new ApiError('auth', 'Add your xAI API key first.');
  const ctrl = new AbortController();
  let reason = null;
  const stop = r => { if (!reason) { reason = r; ctrl.abort(); } };
  const onUser = () => stop('stopped');
  if (signal) { if (signal.aborted) stop('stopped'); else signal.addEventListener('abort', onUser, { once: true }); }
  let idle = setTimeout(() => stop('timeout'), idleMs);
  const total = setTimeout(() => stop('timeout'), totalMs);
  const bump = () => { clearTimeout(idle); idle = setTimeout(() => stop('timeout'), idleMs); };
  const fail = e => {
    if (reason === 'stopped') return new ApiError('stopped', 'Stopped.');
    if (reason === 'timeout') return new ApiError('timeout', `No reply from xAI for ${Math.round(idleMs / 1000)}s, so the request was cancelled. Try again or pick a faster model.`);
    if (e instanceof ApiError) return e;
    return new ApiError('network', 'Could not reach api.x.ai. Check your connection, VPN or ad blocker and try again.', { detail: e && e.message });
  };
  let text = '', usage = null, streamErr = null;
  try {
    const res = await fetchImpl(API_URL, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, Accept: 'text/event-stream' },
      body: JSON.stringify({ ...body, stream: true }),
    });
    bump();
    if (!res.ok) {
      const h = {}; try { res.headers.forEach((v, k) => { h[k.toLowerCase()] = v; }); } catch {}
      throw classifyError(res.status, await res.text().catch(() => ''), h);
    }
    const parser = createSSEParser(frame => {
      const ev = interpretEvent(frame);
      if (ev.kind === 'delta') { text += ev.text; onDelta(text, ev.text); }
      else if (ev.kind === 'thinking') onThinking(ev.text);
      else if (ev.kind === 'completed') { usage = ev.usage || null; if (!text && ev.response) text = outputText(ev.response); }
      else if (ev.kind === 'error') streamErr = new ApiError('server', 'xAI reported an error: ' + ev.message);
    });
    const reader = res.body.getReader(); const dec = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bump();
      parser.push(dec.decode(value, { stream: true }));
      if (streamErr) break;
    }
    parser.end();
    if (streamErr) throw streamErr;
    return { text, usage };
  } catch (e) {
    const err = fail(e); err.partial = text; throw err;
  } finally {
    clearTimeout(idle); clearTimeout(total);
    if (signal) signal.removeEventListener('abort', onUser);
  }
}
// Pull the text out of a final (non-streamed) Responses API object.
export function outputText(resp) {
  if (!resp) return '';
  if (typeof resp.output_text === 'string') return resp.output_text;
  return (resp.output || []).filter(o => o.type === 'message').flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('');
}
