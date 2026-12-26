const assert = require('node:assert'), os = require('node:os'), fs = require('node:fs'), path = require('node:path');
const {newTask, applyEvent, weekCounts, talkParser, isEcho} = require('./logic.js'), {createEngine, readsConnector} = require('./claude.js');

const t = newTask(1, 'x');
applyEvent(t, {type: 'ask', ask: {id: 'a'}}); assert.equal(t.state, 'waiting');
applyEvent(t, {type: 'unask', ask: 'a'}); assert.equal(t.state, 'running');
applyEvent(t, {type: 'end', state: 'stopped', text: ''}); applyEvent(t, {type: 'ask', ask: {id: 'b'}});
assert.deepEqual([t.state, t.asks.length], ['stopped', 0], 'late messages never reopen a task');
const wed = new Date(2026, 11, 23, 12);
assert.deepEqual(weekCounts([{state: 'done', at: +wed}, {state: 'failed', at: +wed}, {state: 'done', at: +new Date(2026, 11, 20)}], wed), [0, 0, 1, 0, 0, 0, 0]);
for (const bad of ['mcp__claude_ai_Gmail__send_message', 'mcp__claude_ai_Gmail__trash_thread', 'mcp__evil__get_x', 'Bash', 'Write']) assert(!readsConnector(bad), bad);

const said = [], orders = [], p = talkParser(s => said.push(s), o => orders.push(o));
for (const c of "Sure, on it. [[task: Email Priya. Say it's Friday.]]\n[[reply 2: make it *short*]] Anything else? Yes") p.push(c); p.end();
assert.deepEqual(said, ['Sure, on it.', 'Anything else?', 'Yes']);
assert.deepEqual(orders, [{reply: null, text: "Email Priya. Say it's Friday."}, {reply: 2, text: 'make it *short*'}]);
assert(isEcho('i am on it now', 'Okay. I am on it now, boss.') && !isEcho('no stop', 'no stop') && !isEcho('send it to Priya today please', 'I am on it now'));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'otto-'));
const play = (text, onAsk) => new Promise(done => {
  const seen = [], engine = createEngine({exe: process.execPath, prefix: [path.join(__dirname, 'fake-claude.js')], root, emit: e => {
    seen.push(e); if (e.type === 'ask') onAsk(engine, e); if (e.type === 'end') done(seen);
  }});
  engine.run({id: 1, persona: 'office', text});
  if (text === 'hang') setTimeout(() => engine.stop(1), 300);
});
(async () => {
  const [yes, no, crash, stopped] = await Promise.all([
    play('go', (en, e) => { en.answer({id: 1, ask: 'wrong', ok: true}); en.answer({id: 1, ask: e.ask.id, ok: true}); }),
    play('go', (en, e) => en.answer({id: 1, ask: e.ask.id, ok: 'true'})), play('crash'), play('hang')]);
  assert.equal(yes.filter(e => e.type === 'ask').length, 1, 'reading a connector does not ask, writing does');
  assert.match(yes.find(e => e.type === 'ask').ask.detail, /b\.txt\s+hi/);
  assert.equal(JSON.parse(yes.at(-1).text).behavior, 'allow');
  assert.equal(JSON.parse(no.at(-1).text).behavior, 'deny', 'only a real yes counts');
  assert.deepEqual([crash.at(-1).state, crash.at(-1).text], ['failed', 'boom']);
  assert.equal(stopped.at(-1).state, 'stopped');
  fs.rmSync(root, {recursive: true, force: true, maxRetries: 5});
  console.log('ok');
})();
