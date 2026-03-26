#!/usr/bin/env node
// PostToolUse hook — increments request counter, counts lines

const fs = require('fs');
const path = require('path');

const STATE_PATH = path.join(__dirname, '..', 'state.json');

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => raw += d);
process.stdin.on('end', () => {
  let input = {};
  try { input = JSON.parse(raw); } catch (e) { process.exit(0); }

  const toolName = input.tool_name || '';
  if (!toolName) process.exit(0);

  let state = {};
  try {
    state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch (e) {
    state = { claude_pid: 0, requests_count: 0, lines_count: 0, tokens: {}, usage: {}, session: {} };
  }

  // Count lines for Write/Edit
  let lines = 0;
  if (toolName === 'Write') {
    lines = (input.tool_input?.content || '').split('\n').length;
  } else if (toolName === 'Edit') {
    lines = (input.tool_input?.new_string || '').split('\n').length;
  }

  // Session detection via PPID — reset if new Claude process
  const currentPid = process.ppid;
  if (state.claude_pid !== currentPid) {
    state.claude_pid = currentPid;
    state.requests_count = 1;
    state.lines_count = lines;
  } else {
    state.requests_count = (state.requests_count || 0) + 1;
    state.lines_count = (state.lines_count || 0) + lines;
  }

  state.tool = { name: toolName, status: 'done' };

  try {
    fs.writeFileSync(STATE_PATH, JSON.stringify(state));
  } catch (e) {}
});
