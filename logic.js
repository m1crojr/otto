const newTask = (id, title) => ({id, title, state: 'running', step: 'Starting', asks: [], session: null, result: '', at: Date.now()});
const isOpen = t => t.state === 'running' || t.state === 'waiting';

// Applies one message from Claude to a task
function applyEvent(t, e) {
  if (e.type === 'session') t.session = e.session;
  if (!isOpen(t)) return;
  if (e.type === 'step') t.step = e.text;
  else if (e.type === 'ask') t.asks.push(e.ask);
  else if (e.type === 'unask') t.asks = t.asks.filter(a => a.id !== e.ask);
  else if (e.type === 'end') { t.asks = []; t.state = e.state; t.result = e.text; t.at = Date.now(); return; }
  t.state = t.asks.length ? 'waiting' : 'running';
}
// Finished tasks per day, Monday first, for the week that contains now
function weekCounts(tasks, now) {
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  const counts = Array(7).fill(0);
  for (const t of tasks) if (t.state === 'done' && t.at >= start) counts[(new Date(t.at).getDay() + 6) % 7]++;
  return counts;
}
// Turns Claude's streamed words into whole sentences to speak, and pulls out [[task: ...]] and [[reply 2: ...]] orders
function talkParser(onSentence, onOrder) {
  let buf = '';
  const speak = s => { s = s.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim(); if (/[a-z0-9]/i.test(s)) onSentence(s); };
  function drain(end) {
    for (;;) {
      const open = buf.indexOf('[['), text = open < 0 ? buf : buf.slice(0, open);
      const cut = text.match(/^[\s\S]*?(?:[.!?]["')]?(?=\s)|\n)/);
      if (cut && cut[0].trim().length > 3) { speak(cut[0]); buf = buf.slice(cut[0].length); continue; }
      if (open < 0) break;
      const close = buf.indexOf(']]', open); if (close < 0) break;
      speak(text);
      const m = buf.slice(open + 2, close).match(/^\s*(?:task|reply\s+(\d+))\s*:\s*([\s\S]+)$/i);
      if (m) onOrder({reply: m[1] ? +m[1] : null, text: m[2].trim()});
      buf = buf.slice(close + 2);
    }
    if (end) { speak(buf.split('[[')[0]); buf = ''; }
  }
  return {push: d => { buf += d; drain(false); }, end: () => drain(true)};
}
// True when the microphone only picked up Otto's own voice from the speakers
function isEcho(heard, spoken) {
  const words = s => s.toLowerCase().match(/[a-z0-9']+/g) || [], h = words(heard), said = new Set(words(spoken));
  return h.length > 3 && h.filter(w => said.has(w)).length / h.length > .85;
}
if (typeof module !== 'undefined') module.exports = {newTask, isOpen, applyEvent, weekCounts, talkParser, isEcho};
