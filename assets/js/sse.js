// Minimal Server-Sent Events parser. Feed it text chunks split anywhere; it calls onEvent({event, data}) per frame.
export function createSSEParser(onEvent) {
  let buf = '';
  let ev = { event: '', data: [] };
  const flush = () => {
    if (ev.data.length || ev.event) onEvent({ event: ev.event || 'message', data: ev.data.join('\n') });
    ev = { event: '', data: [] };
  };
  const line = l => {
    if (l === '') return flush();
    if (l.startsWith(':')) return; // comment / keep-alive
    const i = l.indexOf(':');
    const field = i === -1 ? l : l.slice(0, i);
    let value = i === -1 ? '' : l.slice(i + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') ev.event = value;
    else if (field === 'data') ev.data.push(value);
  };
  return {
    push(chunk) {
      buf += chunk;
      let m;
      while ((m = buf.match(/\r\n|\r|\n/))) {
        // a lone \r at the very end might be the first half of \r\n: wait for more
        if (m[0] === '\r' && m.index === buf.length - 1) break;
        line(buf.slice(0, m.index));
        buf = buf.slice(m.index + m[0].length);
      }
    },
    end() { if (buf) { line(buf); buf = ''; } flush(); },
  };
}

// Turn one SSE frame from either the Responses API or legacy Chat Completions into a small, uniform object.
export function interpretEvent({ event, data }) {
  if (data === '[DONE]') return { kind: 'done' };
  let obj;
  try { obj = JSON.parse(data); } catch { return { kind: 'ignore' }; }
  const type = obj.type || event;
  if (type === 'response.output_text.delta') return { kind: 'delta', text: obj.delta || '' };
  if (type === 'response.reasoning_summary_text.delta') return { kind: 'thinking', text: obj.delta || '' };
  if (type === 'response.completed') return { kind: 'completed', usage: obj.response && obj.response.usage, response: obj.response };
  if (type === 'response.failed' || type === 'response.incomplete') {
    const r = obj.response || {};
    const msg = (r.error && r.error.message) || (r.incomplete_details && r.incomplete_details.reason) || type;
    return { kind: 'error', message: msg };
  }
  if (type === 'error' || obj.error) return { kind: 'error', message: (obj.error && (obj.error.message || obj.error)) || obj.message || 'Stream error' };
  if (obj.choices && obj.choices[0] && obj.choices[0].delta) {
    const d = obj.choices[0].delta;
    if (d.content) return { kind: 'delta', text: d.content };
    if (d.reasoning_content) return { kind: 'thinking', text: d.reasoning_content };
  }
  return { kind: 'ignore', type };
}
