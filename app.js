const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s), body = document.body;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

const people = {
  office: {
    name: 'Otto', tab: 'Office', rgb: [98, 217, 255], tasks: [], log: [],
    lines: {working: 'Heads down. On it.', waiting: 'I need a decision from you.', happy: 'Done. Next.', idle: 'Ready when you are.'},
    hint: 'Give Otto a task', yes: 'Approved. Continuing.', no: 'Understood. I will not do that.', stopped: 'Stopped.',
    quick: ['What is on my calendar today?', 'Summarise my unread email', 'List the biggest files in my Downloads folder'],
    voice: 'bm_george'
  },
  daily: {
    name: 'Momo', tab: 'Daily life', rgb: [255, 190, 92], tasks: [], log: [],
    lines: {working: 'Pottering away on your list!', waiting: 'Quick question for you!', happy: 'Yay, finished one!', idle: 'Nothing to do. Tea?'},
    hint: 'Give Momo a task', yes: 'Lovely, off I go!', no: 'No worries, I will leave it!', stopped: 'Okay, stopped!',
    quick: ['Plan five easy dinners and save a shopping list', 'What am I doing this weekend?', 'Suggest a good film for tonight'],
    voice: 'af_heart'
  }
};
let who = 'office', happyUntil = 0, cpuLog = [];
let asWidget = false, claude = 'checking', replyTo = null, guardUntil = 0, lastAsks = '';
const opened = new Set();
// Live conversation: off, loading, listening, hearing, thinking
let talk = 'off', speaking = false, spoken = [], line = null, numbers = [];
const talking = () => talk !== 'off' && talk !== 'loading';

// Finished tasks survive a restart; anything cut off by closing the app is marked as stopped
try {
  const saved = JSON.parse(localStorage.tasks || '{}');
  for (const k in people) {
    people[k].tasks = (saved[k] || []).map(t => isOpen(t) ? {...t, state: 'stopped', asks: [], result: 'Otto was closed before this finished.'} : t);
    const last = people[k].tasks[0];
    if (last) people[k].log.push({me: 1, t: last.title}, {t: last.result});
  }
} catch { localStorage.removeItem('tasks'); }
const save = () => { localStorage.tasks = JSON.stringify(Object.fromEntries(Object.keys(people).map(k => [k, people[k].tasks = people[k].tasks.slice(0, 60)]))); };

const inState = (k, ...s) => people[k].tasks.filter(t => s.includes(t.state));
const asksOf = k => inState(k, 'waiting').flatMap(t => t.asks.map(a => ({...a, task: t})));
const mood = () => performance.now() < happyUntil ? 'happy' : inState(who, 'waiting').length ? 'waiting' : inState(who, 'running').length ? 'working' : 'idle';

function tell(k, text) {
  people[k].log.push({t: text});
  if (talking() && k === who) aloud(text);
}
function aloud(text) { spoken = [...spoken.slice(-5), text]; desktop.voice({type: 'speak', text, voice: people[who].voice}); }

// Work number N in the conversation is numbers[N - 1]
function order({reply, text}) {
  const old = reply && people[who].tasks.find(t => t.id === numbers[reply - 1]);
  if (old && isOpen(old)) return tell(who, 'That one is still running. I will need to wait for it to finish first.');
  replyTo = old ? old.id : null;
  const id = start(text, asked.length > 90 ? asked.slice(0, 90) + '...' : asked);
  if (id && !old) numbers.push(id);
}
let parser = null, asked = '';
function converse(text) {
  desktop.voice({type: 'hush'}); happyUntil = 0; line = null; talk = 'thinking'; asked = text;
  people[who].log.push({me: 1, t: text}); parser = newParser(true); desktop.talk({persona: who, text}); render();
}
// Orders are only taken from answers to the user, never from answers to a worker's report
const newParser = fromUser => talkParser(s => {
  if (!line) people[who].log.push(line = {t: ''});
  line.t += (line.t ? ' ' : '') + s; aloud(s); render();
}, o => { if (fromUser) order(o); });
const reports = [];
function report(t) {
  if (!numbers.includes(t.id)) numbers.push(t.id);
  reports.push(`Worker report, number ${numbers.indexOf(t.id) + 1}, ${t.state}. Job: ${t.title.slice(0, 200)}\nResult: ${t.result.slice(0, 3000)}`); passOn();
}
function passOn() {
  if (!reports.length || parser || talk !== 'listening') return;
  line = null; parser = newParser(false); talk = 'thinking'; desktop.talk({persona: who, text: reports.splice(0).join('\n\n')}); render();
}
desktop.onTalk(e => {
  if (e.persona !== who || !parser || !talking()) return;
  if (e.type === 'text') return parser.push(e.text);
  parser.end(); parser = null; if (talk === 'thinking') talk = 'listening';
  if (e.failed) tell(who, e.failed);
  render(); passOn();
});
desktop.onVoice(e => {
  if (talk === 'off') return;
  if (e.type === 'speaking') speaking = e.on;
  else if (e.type === 'ready') { talk = 'listening'; tell(who, `${people[who].name} here. I'm listening.`); }
  else if (e.type === 'hearing') { if (e.on) talk = 'hearing'; else if (talk === 'hearing') talk = 'thinking'; }
  else if (e.type === 'heard') {
    if (e.text && !isEcho(e.text, spoken.join(' '))) return converse(e.text);
    if (!parser) talk = 'listening';
    passOn();
  } else if (e.type === 'error') { setTalk(false); people[who].log.push({t: e.text}); }
  render();
});
function setTalk(on) {
  talk = on ? 'loading' : 'off'; speaking = false; parser = null; reports.length = 0; spoken = [];
  desktop.voice({type: 'listen', on, persona: who}); render();
}

const bar = (label, p) => `<div class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><i style="width:${p}%"></i></div>`;
const active = t => `<article class="task"><h3>${esc(t.title)}</h3><p data-step="${t.id}">${esc(t.step)}</p><div class="bar run"><i></i></div><div class="row"><button data-stop="${t.id}">Stop</button></div></article>`;
const label = {done: 'Finished', failed: 'Did not finish', stopped: 'Stopped'};
const closed = t => `<article class="task done"><details data-id="${t.id}" ${opened.has(t.id) ? 'open' : ''}><summary><h3>${esc(t.title)}</h3><span>${label[t.state]}</span></summary><p>${esc(t.result)}</p><div class="row"><button data-reply="${t.id}">Reply</button></div></details></article>`;
const askCard = a => `<article class="ask"><h3>${esc(a.title)}</h3><p>For: ${esc(a.task.title)}</p><pre tabindex="0">${esc(a.detail)}</pre><div class="row"><button class="yes" data-yes="${esc(a.id)}" data-task="${a.task.id}">Approve</button><button data-no="${esc(a.id)}" data-task="${a.task.id}">Deny</button></div></article>`;
const setup = () => claude === 'signed-out' ? '<div class="card"><h3>Sign in to start real tasks</h3><p>Uses your normal Claude account and plan. Your browser opens, and Otto never sees your password.</p><button class="go" data-act="login">Sign in to Claude</button></div>'
  : claude === 'missing' ? '<div class="card"><h3>Claude Code is not installed</h3><p>Install it, then open Otto again.</p></div>' : '';

function render() {
  const me = people[who], asks = asksOf(who), runs = inState(who, 'running'), m = mood();
  const key = who + asks.map(a => a.id).join();
  if (key !== lastAsks) { lastAsks = key; guardUntil = performance.now() + 500; } // a card that just moved cannot be approved by accident
  Object.assign(body.dataset, {persona: who, mood: m});
  document.title = $('#name').textContent = me.name;
  const say = talk === 'loading' ? 'Warming up my voice...' : talk === 'hearing' ? 'Listening to you...' : talk === 'thinking' ? 'Thinking...' : talk === 'listening' && m !== 'waiting' ? 'Microphone on. Just talk.' : me.lines[m];
  if ($('#say').textContent !== say) $('#say').textContent = say;
  body.dataset.talk = talk;
  $$('.who button').forEach(b => {
    const n = asksOf(b.dataset.who).length;
    b.innerHTML = people[b.dataset.who].tab + (n ? `<i>${n} waiting</i>` : '');
    b.setAttribute('aria-pressed', b.dataset.who === who);
  });
  const total = asksOf('office').length + asksOf('daily').length;
  desktop.widgetState({...coreState(), name: me.name, total});
  $('#log').innerHTML = me.log.slice(-30).map(l => `<p class="${l.me ? 'me' : l.t.length > 110 ? 'long' : ''}">${esc(l.t)}</p>`).join('');
  const last = $('#log').lastElementChild; if (last) $('#log').scrollTop = last.offsetTop - $('#log').offsetTop - 24;
  const old = inState(who, 'done', 'failed', 'stopped');
  $('#board').innerHTML = setup() + (asks.length ? `<h2>Needs your decision</h2>${asks.map(askCard).join('')}` : '')
    + `<h2>Working on</h2>${runs.map(active).join('') || `<p class="empty">${asks.length ? 'Nothing else is running.' : 'Nothing running. Type a task below or pick a quick start.'}</p>`}`
    + (old.length ? `<h2>Finished</h2>${old.map(closed).join('')}` : '');
  $('#quick').innerHTML = me.quick.map((q, i) => `<button data-quick="${i}">${esc(q)}</button>`).join('');
  const today = (new Date().getDay() + 6) % 7, counts = weekCounts(me.tasks, Date.now()), top = Math.max(...counts, 1);
  $('#week').innerHTML = counts.map((n, i) => `<div class="${i === today ? 'today' : ''}">${i > today ? '' : n}<i style="height:${n / top * 48}px"></i>${'MTWTFSS'[i]}</div>`).join('');
  const target = me.tasks.find(t => t.id === replyTo);
  $('#replying').hidden = !target;
  if (target) $('#replying').innerHTML = `<span>Replying to: ${esc(target.title.slice(0, 50))}</span><button data-act="fresh">New task instead</button>`;
  $('form input').placeholder = talking() ? 'Just talk, or type here' : target ? 'Type your reply' : me.hint;
  $('form .go').textContent = talking() ? 'Say' : target ? 'Reply' : 'Start task';
  $$('[data-act=voice]').forEach(b => { b.textContent = talk === 'off' ? 'Talk' : 'Stop talking'; b.setAttribute('aria-pressed', talk !== 'off'); });
}

function start(text, spokenTitle) {
  if (claude !== 'ready') { tell(who, claude === 'checking' ? 'Still connecting to Claude. Try again in a moment.' : 'Please sign in to Claude first.'); render(); return false; }
  const me = people[who], old = me.tasks.find(t => t.id === replyTo);
  const t = old || newTask(crypto.randomUUID(), spokenTitle || text);
  if (old) Object.assign(old, {state: 'running', step: 'Starting', asks: []});
  me.tasks = [t, ...me.tasks.filter(x => x !== t)];
  replyTo = null; if (!spokenTitle) me.log.push({me: 1, t: text});
  desktop.run({id: t.id, persona: who, text, resume: t.session});
  save(); render(); return t.id;
}
desktop.onTask(e => {
  const k = Object.keys(people).find(k => people[k].tasks.some(t => t.id === e.id)); if (!k) return;
  const t = people[k].tasks.find(t => t.id === e.id), was = t.state;
  applyEvent(t, e);
  if (e.type === 'step' && was === t.state) { $$(`[data-step="${t.id}"]`).forEach(p => p.textContent = t.step); return; }
  if (e.type === 'ask') tell(k, talking() ? `I need your approval on screen. ${e.ask.title}` : e.ask.title);
  if (e.type === 'end') {
    if (talking() && k === who && t.state !== 'stopped') report(t);
    else tell(k, t.state === 'stopped' ? people[k].stopped : t.result);
    if (t.state === 'done' && k === who) { happyUntil = performance.now() + 2500; if (!talking() && /\?\s*$/.test(t.result)) replyTo = t.id; } // it asked something, so the next message answers it
    if (t.state === 'failed') checkClaude();
  }
  save(); render();
});
async function checkClaude() {
  claude = await desktop.claudeStatus(); render();
}
function recap() {
  const line = (l, s) => inState(who, s).slice(0, 5).map(t => t.title).join(', ').replace(/^(?=.)/, l + ': ');
  return [line('Waiting for you', 'waiting'), line('Still going', 'running'), line('Finished', 'done'), line('Did not finish', 'failed')].filter(Boolean).join('\n') || 'Nothing yet.';
}
window.addEventListener('focus', () => { asWidget = false; });
const coreState = () => ({paused: asWidget, who, rgb: people[who].rgb, mood: mood(), open: people[who].tasks.filter(isOpen).map(t => t.state), speaking, hearing: talk === 'hearing'});

const acts = {
  widget: () => { asWidget = true; render(); desktop.widget(); },
  recap: () => { people[who].log.push({me: 1, t: 'What did I miss?'}); tell(who, recap()); render(); },
  voice: () => claude === 'ready' || talk !== 'off' ? setTalk(talk === 'off') : (people[who].log.push({t: 'Please sign in to Claude first.'}), render()),
  login: async () => { desktop.claudeLogin(); for (let i = 0; i < 100 && claude !== 'ready'; i++) { await new Promise(r => setTimeout(r, 3000)); await checkClaude(); } },
  fresh: () => { replyTo = null; render(); $('form input').focus(); },
  folder: () => desktop.openFolder()
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.who) {
    if (d.who === who) return;
    who = d.who; replyTo = null; happyUntil = 0; numbers = []; parser = null; reports.length = 0; desktop.voice({type: 'hush'});
    if (talking()) { talk = 'listening'; tell(who, `${people[who].name} here.`); }
    render();
  }
  else if (d.act) acts[d.act]();
  else if (d.quick) { replyTo = null; start(people[who].quick[d.quick]); }
  else if (d.stop) desktop.stop(d.stop);
  else if (d.reply) { replyTo = d.reply; render(); $('form input').focus(); }
  else if (d.yes || d.no) {
    if (d.yes && performance.now() < guardUntil) return;
    tell(who, d.yes ? people[who].yes : people[who].no);
    desktop.answer({id: d.task, ask: d.yes || d.no, ok: !!d.yes});
    $('form input').focus();
  }
});
document.addEventListener('toggle', e => { const id = e.target.dataset?.id; if (id) e.target.open ? opened.add(id) : opened.delete(id); }, true);
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const input = e.target.elements.t, text = input.value.trim();
  if (!text) return;
  if (talking()) { converse(text); input.value = ''; } else if (start(text)) input.value = '';
});


const tick = () => { if (body.dataset.mood !== mood()) render(); };
async function readPc() {
  const s = await desktop.stats(), gb = n => (n / 2 ** 30).toFixed(n < 2 ** 36 ? 1 : 0), pct = (a, b) => Math.round(a / b * 100);
  cpuLog = [...cpuLog.slice(-59), s.cpu];
  const x0 = 60 - cpuLog.length;
  const pts = cpuLog.map((v, i) => `${x0 + i},${39 - v * .38}`).join(' ');
  $('#line').setAttribute('points', pts); $('#area').setAttribute('d', `M${x0},40 L${pts} L59,40Z`);
  $('#cpu').textContent = s.cpu + '%';
  const h = Math.floor(s.uptime / 3600);
  $('#pc').innerHTML = `<div><dt>Memory</dt><dd>${gb(s.memUsed)} of ${gb(s.memTotal)} GB</dd>${bar('Memory', pct(s.memUsed, s.memTotal))}</div>`
    + (s.diskTotal ? `<div><dt>Storage</dt><dd>${gb(s.diskUsed)} of ${gb(s.diskTotal)} GB</dd>${bar('Storage', pct(s.diskUsed, s.diskTotal))}</div>` : '')
    + `<div><dt>Running for</dt><dd>${h >= 24 ? Math.floor(h / 24) + ' d ' : ''}${h % 24} h ${Math.floor(s.uptime / 60) % 60} min</dd></div>`;
}


render(); readPc();
setInterval(tick, 1000); setInterval(readPc, 2000);
checkClaude();
