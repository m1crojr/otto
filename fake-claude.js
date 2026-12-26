// Test stand-in that speaks Claude Code's stream format
const say = m => process.stdout.write(JSON.stringify(m) + '\n');
require('node:readline').createInterface({input: process.stdin}).on('line', l => {
  const m = JSON.parse(l);
  if (m.type === 'user') {
    if (m.message.content === 'crash') { process.stderr.write('boom'); process.exit(3); }
    if (m.message.content === 'hang') return;
    say({type: 'system', subtype: 'init', session_id: 's1'});
    say({type: 'control_request', request_id: 'r0', request: {subtype: 'can_use_tool', tool_name: 'mcp__claude_ai_Gmail__search_threads', input: {q: 'x'}}});
    say({type: 'assistant', message: {content: [{type: 'tool_use', name: 'Write', input: {file_path: 'C:\\a\\b.txt', content: 'hi'}}]}});
    say({type: 'control_request', request_id: 'r1', request: {subtype: 'can_use_tool', tool_name: 'Write', input: {file_path: 'C:\\a\\b.txt', content: 'hi'}}});
  } else if (m.type === 'control_response' && m.response.request_id === 'r1')
    say({type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(m.response.response), session_id: 's1'});
}).on('close', () => process.exit());
