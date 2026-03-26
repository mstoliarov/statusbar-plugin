#!/usr/bin/env node
// SessionStart hook — auto-configures statusLine in settings.json on first run

const fs = require('fs');
const path = require('path');
const os = require('os');

const PLUGIN_ROOT = path.join(__dirname, '..');
const SETTINGS_PATH = path.join(os.homedir(), '.claude', 'settings.json');
const STATE_PATH = path.join(PLUGIN_ROOT, 'state.json');
const STATUSLINE_CMD = `node "${path.join(PLUGIN_ROOT, 'scripts', 'statusline.js').replace(/\\/g, '/')}"`;

// --- Patch settings.json with statusLine if missing ---
try {
  let settings = {};
  if (fs.existsSync(SETTINGS_PATH)) {
    settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
  }

  if (!settings.statusLine) {
    settings.statusLine = { type: 'command', command: STATUSLINE_CMD };
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2));
  }
} catch (e) {
  // Non-fatal — settings patch failed
}

// --- Initialize state.json if missing ---
if (!fs.existsSync(STATE_PATH)) {
  const state = {
    claude_pid: process.ppid,
    requests_count: 0,
    lines_count: 0,
    tokens: { input: 0, output: 0 },
    usage: {},
    session: { start_iso: new Date().toISOString() }
  };
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
} else {
  // Update PID and reset counters if new session
  try {
    const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    if (state.claude_pid !== process.ppid) {
      state.claude_pid = process.ppid;
      state.requests_count = 0;
      state.lines_count = 0;
      state.tokens = { input: 0, output: 0 };
      state.session = { start_iso: new Date().toISOString() };
      fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
    }
  } catch (e) {}
}
